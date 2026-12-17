#!/usr/bin/env python3
"""Build a signed release artifact for ONE first-party marketplace plugin.

Twin of tools/build_release.py, but the allowlist is a single plugin folder. Emits,
into --out:
  plugin-<id>-<version>.zip   deterministic zip of the plugin folder (plugin.json at
                              the zip root; sorted entries, fixed 1980 timestamp, 0644)
  version.json                {id, placement, version, files:{relpath:sha256}}
  SHA256SUMS                  coreutils-style line for the zip
  SHA256SUMS.sig             detached Ed25519 signature over SHA256SUMS (hex), when a
                              signing seed is provided (--sign-seed-hex or LUMEN_MARKETPLACE_SIGNING_KEY)
  catalog-entry.json          a ready-to-paste marketplace catalog entry (fill in the URLs)

The platform's marketplace verifies SHA256SUMS.sig against the PINNED marketplace key
(dev_server.py:_MARKETPLACE_PUBKEY_HEX / _admin_lib.php:MARKETPLACE_PUBKEY) fail-closed,
then the zip's sha256 from those authenticated bytes — the SAME chain as the core updater.

Usage:
  python tools/build_plugin_release.py js/modules/tools/screenshot --out dist/plugins
  LUMEN_MARKETPLACE_SIGNING_KEY=<64-hex-seed> python tools/build_plugin_release.py <dir> --out <out>
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
try:
    import ed25519_pure as _ed25519
except Exception:
    _ed25519 = None

# Identity-bearing files only (mirrors the trust hash extension set); skip dotfiles.
_HASH_EXT = {".js", ".json", ".mjs", ".css", ".html"}
_FIXED_DT = (1980, 1, 1, 0, 0, 0)

# The id names a folder (marketplace/plugins/<id>, js/modules/<placement>/<id>) and the
# version a file (plugin-<id>-<version>.zip), so both must be one plain path segment.
# Same id rule as the installer (dev_server._SAFE_FOLDER_RE), which refuses any other id:
# it already excludes ".", "..", separators and drive letters. \Z, not $, so a trailing
# newline cannot slip through.
_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9._-]*\Z", re.ASCII)
_SAFE_VERSION_RE = re.compile(r"^[0-9A-Za-z][0-9A-Za-z.+-]*\Z", re.ASCII)


def id_problem(pid) -> str | None:
    """Why ``pid`` cannot be a plugin id, or None when it can."""
    if not isinstance(pid, str) or not pid:
        return "the plugin id must be a non-empty string"
    if not _SAFE_ID_RE.match(pid):
        return (f"invalid plugin id {pid!r}: letters, digits, '_', '.', '-' only, "
                "starting with a letter, digit or '_'")
    return None


def version_problem(version) -> str | None:
    """Why ``version`` cannot be a plugin version, or None when it can."""
    if not isinstance(version, str) or not version:
        return "the plugin version must be a non-empty string"
    if not _SAFE_VERSION_RE.match(version) or ".." in version:
        return (f"invalid plugin version {version!r}: letters, digits, '.', '+', '-' only, "
                "no '..'")
    return None


_ASSET_REL_RE = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9._-]*(/[A-Za-z0-9_][A-Za-z0-9._-]*)*\Z", re.ASCII)


def asset_lists_problem(meta: dict, plugin_dir: Path) -> str | None:
    """Why plugin.json ``scripts`` / ``styles`` cannot be honoured, or None.

    Twin of the registry's check (js/core/plugin-registry.js): relative paths inside
    the plugin folder, ``.js`` / ``.css``, each naming a file the package contains.
    """
    for field, ext in (("scripts", ".js"), ("styles", ".css")):
        lst = meta.get(field)
        if lst is None:
            continue
        if not isinstance(lst, list):
            return f'"{field}" must be an array of relative file paths'
        for rel in lst:
            if (not isinstance(rel, str) or not _ASSET_REL_RE.match(rel)
                    or any(set(seg) == {"."} for seg in rel.split("/"))
                    or not rel.lower().endswith(ext)):
                return f'"{field}" entry {rel!r} is not a relative {ext} path inside the plugin folder'
            if not (plugin_dir / rel).is_file():
                return f'"{field}" entry {rel!r} is not a file of the plugin'
    return None


def _sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


# What the host installer accepts in a package (twins: dev_server._PLUGIN_ENTRY_EXT /
# _plugin_entry_allowed, api/_admin_lib.php mkt_plugin_entry_allowed) and its caps.
_ENTRY_EXT = frozenset({"js", "mjs", "json", "css", "html", "md", "txt", "png", "jpg", "jpeg",
                        "gif", "webp", "svg", "woff", "woff2", "ttf", "otf", "wasm", "glsl",
                        "frag", "vert", "map"})
_MAX_ENTRIES, _MAX_TOTAL = 500, 24 * 1024 * 1024


def _entry_allowed(rel: str) -> bool:
    base = rel.rsplit("/", 1)[-1]
    if not base or base.startswith("."):
        return False
    if "." not in base:
        return True
    return base.rsplit(".", 1)[1].lower() in _ENTRY_EXT


def seed_problem(seed_hex, pinned_hex: str = "") -> str | None:
    """Why ``seed_hex`` cannot sign a marketplace package, or None when it can."""
    try:
        seed = bytes.fromhex((seed_hex or "").strip())
    except ValueError:
        return "the signing seed is not hexadecimal"
    if len(seed) != 32:
        return "the signing seed must be 32 bytes (64 hex characters)"
    if pinned_hex and _ed25519 is not None:
        if _ed25519.publickey(seed).hex() != pinned_hex.strip().lower():
            return ("the signing seed does not match the pinned marketplace key "
                    "(dev_server._MARKETPLACE_PUBKEY_HEX): hosts would reject the package")
    return None


def _iter_files(plugin_dir: Path):
    for p in sorted(plugin_dir.rglob("*")):
        if not p.is_file():
            continue
        parts = p.relative_to(plugin_dir).parts
        if any(part.startswith(".") or part == "__pycache__" for part in parts):
            continue
        yield p


_IMAGE_EXT = {"png": b"\x89PNG\r\n\x1a\n", "jpg": b"\xff\xd8\xff", "jpeg": b"\xff\xd8\xff", "gif": b"GIF8"}
_MAX_IMAGES, _MAX_IMAGE_BYTES, _MAX_LOGO_BYTES = 12, 512 * 1024, 128 * 1024
_MAX_SECTIONS = 12


def _image_ok(ext: str, data: bytes) -> bool:
    if ext == "webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return data.startswith(_IMAGE_EXT[ext])


def _picture_path(entry):
    return entry.get("path") if isinstance(entry, dict) else entry


def _picture_problem(label: str, entry, plugin_dir: Path, limit: int) -> str | None:
    rel = _picture_path(entry)
    if (not isinstance(rel, str) or not _ASSET_REL_RE.match(rel)
            or any(set(seg) == {"."} for seg in rel.split("/"))):
        return f'"{label}" entry {rel!r} is not a relative path inside the plugin folder'
    ext = rel.rsplit(".", 1)[-1].lower()
    if ext not in (*_IMAGE_EXT, "webp"):
        return f'"{label}" entry {rel!r}: only png, jpg, webp and gif pictures are accepted'
    f = plugin_dir / rel
    if not f.is_file():
        return f'"{label}" entry {rel!r} is not a file of the plugin'
    data = f.read_bytes()
    if len(data) > limit:
        return f'"{label}" entry {rel!r} is {len(data)} bytes; {limit // 1024} KiB at most'
    if not _image_ok(ext, data):
        return f'"{label}" entry {rel!r} is not really a .{ext} picture'
    if isinstance(entry, dict):
        cap = entry.get("caption")
        if set(entry) - {"path", "caption"} or (cap is not None and (not isinstance(cap, str) or len(cap) > 240)):
            return f'"{label}" entry {rel!r}: only "path" and a "caption" of 240 characters at most are accepted'
    return None


def images_problem(meta: dict, plugin_dir: Path) -> str | None:
    """Why the pictures of plugin.json cannot be shown, or None. ``images`` = the
    illustrations (the first is the cover), each a relative path or {"path", "caption"};
    ``logo`` = the small mark; ``sections`` = the Description block (title, text, image
    index). Relative paths inside the plugin folder, png / jpeg / webp / gif (never svg),
    each a real picture of at most 512 KiB (128 KiB for the logo), twelve at most."""
    imgs = meta.get("images")
    if imgs is not None:
        if not isinstance(imgs, list) or len(imgs) > _MAX_IMAGES:
            return f'"images" must be a list of at most {_MAX_IMAGES} pictures'
        for entry in imgs:
            problem = _picture_problem("images", entry, plugin_dir, _MAX_IMAGE_BYTES)
            if problem:
                return problem
    if meta.get("logo") is not None:
        problem = _picture_problem("logo", meta["logo"], plugin_dir, _MAX_LOGO_BYTES)
        if problem:
            return problem
    secs = meta.get("sections")
    if secs is not None:
        if not isinstance(secs, list) or len(secs) > _MAX_SECTIONS:
            return f'"sections" must be a list of at most {_MAX_SECTIONS} sections'
        n_img = len(imgs or [])
        for i, s in enumerate(secs):
            if not isinstance(s, dict) or set(s) - {"title", "text", "image"}:
                return f'"sections"[{i}] must be an object with "title", "text" and an optional "image"'
            if not isinstance(s.get("title", ""), str) or len(s.get("title", "")) > 120:
                return f'"sections"[{i}].title must be a string of 120 characters at most'
            if not isinstance(s.get("text", ""), str) or len(s.get("text", "")) > 2400:
                return f'"sections"[{i}].text must be a string of 2400 characters at most'
            if not (s.get("title") or "").strip() and not (s.get("text") or "").strip():
                return f'"sections"[{i}] has neither a title nor a text'
            img = s.get("image")
            if img is not None and (not isinstance(img, int) or isinstance(img, bool) or not 0 <= img < n_img):
                return f'"sections"[{i}].image must be the index of one of the {n_img} "images"'
    return None


def image_files(meta: dict, plugin_dir: Path) -> list:
    """[(relative path, extension, bytes, sha256, caption)] of the declared pictures, in order."""
    out = []
    for entry in meta.get("images") or []:
        rel = _picture_path(entry)
        data = (plugin_dir / rel).read_bytes()
        out.append((rel, rel.rsplit(".", 1)[-1].lower().replace("jpeg", "jpg"), data, _sha256_bytes(data),
                    (entry.get("caption") or "") if isinstance(entry, dict) else ""))
    return out


def logo_file(meta: dict, plugin_dir: Path):
    """(extension, bytes, sha256) of the logo, or None."""
    rel = _picture_path(meta.get("logo"))
    if not rel:
        return None
    data = (plugin_dir / rel).read_bytes()
    return rel.rsplit(".", 1)[-1].lower().replace("jpeg", "jpg"), data, _sha256_bytes(data)


def changelog_problem(plugin_dir: Path, version: str) -> str | None:
    """Why the plugin's CHANGELOG.md cannot describe ``version``, or None when it does.

    Every published version says what it changed: the file must hold a `## <version>`
    section with notes in it. The latest sections travel in the signed catalog entry,
    so an operator reads them before applying an update."""
    import dev_server
    f = plugin_dir / dev_server.PLUGIN_CHANGELOG_FILE
    if not f.is_file():
        return (f"{f.name} is missing: add one with a '## {version}' section "
                "(- **Title**: what changed) before publishing")
    if f.stat().st_size > dev_server._PLUGIN_CL_MAX_BYTES:
        return f"{f.name} is larger than {dev_server._PLUGIN_CL_MAX_BYTES // 1024} KiB"
    sections = dev_server._parse_plugin_changelog(f.read_text(encoding="utf-8", errors="replace"))
    mine = next((s for s in sections if s["version"] == version), None)
    if mine is None:
        return f"{f.name} has no '## {version}' section: describe this version before publishing it"
    if not mine["notes"]:
        return f"the '## {version}' section of {f.name} is empty"
    return None


def changelog_digest(plugin_dir: Path) -> list:
    """The sections the catalog entry carries (newest first, clipped), [] without a file."""
    import dev_server
    f = plugin_dir / dev_server.PLUGIN_CHANGELOG_FILE
    if not f.is_file():
        return []
    return dev_server._plugin_changelog_digest(f.read_text(encoding="utf-8", errors="replace"))


def _download_cap() -> int:
    """The size hosts refuse to download for one package (dev_server._MARKETPLACE_MAX_ZIP)."""
    import dev_server
    return int(dev_server._MARKETPLACE_MAX_ZIP)


def build(plugin_dir: Path, out_dir: Path, seed_hex: str | None) -> dict:
    plugin_dir = plugin_dir.resolve()
    meta_path = plugin_dir / "plugin.json"
    if not meta_path.is_file():
        raise SystemExit(f"plugin.json introuvable dans {plugin_dir}")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    pid = meta.get("id") or plugin_dir.name
    placement = meta.get("placement") or plugin_dir.parent.name
    version = meta.get("version") or "0.0.0"
    problem = id_problem(pid) or version_problem(version)
    if problem:
        raise SystemExit(f"ERROR: {problem} ({meta_path})")
    problem = asset_lists_problem(meta, plugin_dir) or images_problem(meta, plugin_dir)
    if problem:
        raise SystemExit(f"ERROR: {problem} ({meta_path})")
    # lang-parts/ is a development scaffold (per-package dictionaries merged into lang/ at integration):
    # a release that still carries it would ship translations the plugin never reads.
    if (plugin_dir / "lang-parts").exists():
        raise SystemExit(f"ERROR: {plugin_dir / 'lang-parts'} must be merged into lang/ and deleted before a release")
    if seed_hex:
        problem = seed_problem(seed_hex)
        if problem:
            raise SystemExit(f"ERROR: {problem}")
    members = []
    for p in _iter_files(plugin_dir):
        members.append((p.relative_to(plugin_dir).as_posix(), p))
    refused = [rel for rel, _ in members if not _entry_allowed(rel)]
    if refused:
        raise SystemExit("ERROR: the host installer refuses these files, remove them from "
                         f"{plugin_dir}: {', '.join(refused)}")
    if len(members) > _MAX_ENTRIES:
        raise SystemExit(f"ERROR: {len(members)} files; the host installer accepts {_MAX_ENTRIES} at most")
    if sum(p.stat().st_size for _, p in members) > _MAX_TOTAL:
        raise SystemExit("ERROR: the package exceeds the 24 MiB the host installer accepts")
    out_dir.mkdir(parents=True, exist_ok=True)

    zip_name = f"plugin-{pid}-{version}.zip"
    zip_path = out_dir / zip_name

    files = {}   # relpath -> sha256 (identity files, for version.json)
    members = []
    for p in _iter_files(plugin_dir):
        rel = p.relative_to(plugin_dir).as_posix()
        data = p.read_bytes()
        members.append((rel, data))
        if p.suffix.lower() in _HASH_EXT:
            files[rel] = _sha256_bytes(data)

    # Deterministic zip: sorted, fixed timestamp, 0644 — byte-stable across machines.
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel, data in sorted(members):
            zi = zipfile.ZipInfo(rel, date_time=_FIXED_DT)
            zi.external_attr = 0o644 << 16
            zi.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(zi, data)

    zip_bytes = zip_path.read_bytes()
    max_zip = _download_cap()
    if len(zip_bytes) > max_zip:
        zip_path.unlink(missing_ok=True)
        raise SystemExit(f"ERROR: the package zip is {len(zip_bytes)} bytes; hosts download "
                         f"{max_zip // (1024 * 1024)} MiB at most, so it could never be installed")
    zip_digest = _sha256_bytes(zip_bytes)

    (out_dir / "version.json").write_text(
        json.dumps({"id": pid, "placement": placement, "version": version, "files": files},
                   indent=2, ensure_ascii=False), encoding="utf-8")

    # Write SHA256SUMS as raw bytes (LF) so the SIGNED bytes == the PUBLISHED bytes —
    # write_text would translate \n→\r\n on Windows and break signature verification.
    sums_bytes = f"{zip_digest}  {zip_name}\n".encode("utf-8")
    (out_dir / "SHA256SUMS").write_bytes(sums_bytes)

    signed = False
    if seed_hex:
        if _ed25519 is None:
            raise SystemExit("ed25519_pure indisponible — impossible de signer")
        seed = bytes.fromhex(seed_hex.strip())
        sig = _ed25519.sign(seed, sums_bytes)
        (out_dir / "SHA256SUMS.sig").write_text(sig.hex() + "\n", encoding="utf-8", newline="\n")
        signed = True

    (out_dir / "catalog-entry.json").write_text(json.dumps({
        "id": pid, "name": meta.get("name") or pid, "placement": placement,
        "subtype": meta.get("subtype"), "description": meta.get("description") or "",
        "creator": meta.get("creator"), "icon": meta.get("icon"),
        "platformCompat": meta.get("platformCompat"),
        "sandboxCapabilities": meta.get("sandboxCapabilities"),
        "latestVersion": version,
        "assetUrl": f"https://…/{zip_name}",
        "sumsUrl": "https://…/SHA256SUMS",
        "sigUrl": "https://…/SHA256SUMS.sig",
        "sha256": zip_digest,
    }, indent=2, ensure_ascii=False), encoding="utf-8")

    return {"id": pid, "version": version, "placement": placement, "zip": zip_name, "sha256": zip_digest,
            "signed": signed, "changelog": changelog_digest(plugin_dir),
            "images": [(ext, data, digest, cap) for _rel, ext, data, digest, cap in image_files(meta, plugin_dir)],
            "logo": logo_file(meta, plugin_dir),
            "sections": meta.get("sections") or []}


def main() -> None:
    ap = argparse.ArgumentParser(description="Build a signed marketplace plugin release.")
    ap.add_argument("plugin_dir", help="path to the plugin folder (contains plugin.json)")
    ap.add_argument("--out", default="dist/plugins", help="output directory")
    ap.add_argument("--sign-seed-hex", default=os.environ.get("LUMEN_MARKETPLACE_SIGNING_KEY", ""),
                    help="Ed25519 private seed (64 hex chars); or set LUMEN_MARKETPLACE_SIGNING_KEY")
    args = ap.parse_args()
    if args.sign_seed_hex:
        import dev_server
        pinned = getattr(dev_server, "_MARKETPLACE_PUBKEY_HEX", "")
        problem = seed_problem(args.sign_seed_hex, pinned)
        if problem:
            raise SystemExit(f"ERROR: {problem}")
    info = build(Path(args.plugin_dir), Path(args.out), args.sign_seed_hex or None)
    print(json.dumps({**info, "images": len(info["images"]), "logo": bool(info["logo"])}, indent=2, ensure_ascii=False))
    if not info["signed"]:
        print("⚠  non signé (aucun seed) — intégrité sha256 seule. "
              "Fournir --sign-seed-hex ou LUMEN_MARKETPLACE_SIGNING_KEY pour signer.", file=sys.stderr)


if __name__ == "__main__":
    main()
