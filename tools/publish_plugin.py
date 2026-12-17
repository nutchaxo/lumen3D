#!/usr/bin/env python3
"""One-command marketplace publisher.

Takes a plugin folder, packages + signs it, adds/updates it in the signed
marketplace catalog, and (with --push) commits + pushes so it goes LIVE on GitHub
immediately — no other step needed.

    python tools/publish_plugin.py js/modules/tools/my-plugin            # prepare only
    python tools/publish_plugin.py path/to/my-plugin --push              # + go live
    python tools/publish_plugin.py path/to/my-plugin --recommended false --push
    python tools/publish_plugin.py --remove my-plugin --push             # unpublish
    python tools/publish_plugin.py --resign                              # next serial, same content

The signing seed is read from secrets/marketplace-signing-seed.hex (or the
LUMEN_MARKETPLACE_SIGNING_KEY env var - NOT LUMEN_SIGNING_KEY, which is the core
release key: a catalog signed with it is rejected by every host). The catalog's public URL base is derived from the
platform's pinned _MARKETPLACE_CATALOG_URL, so the asset URLs always match what
the running platform fetches. Ed25519 signatures are deterministic, so re-running
on an unchanged plugin produces no git change (nothing to commit — handled).
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
import os
import shutil
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))

# Windows consoles default to cp1252 and choke on the ✓/⚠ status glyphs; force UTF-8.
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass
import ed25519_pure as ed                      # noqa: E402
import tools.build_plugin_release as bpr       # noqa: E402
import dev_server                              # noqa: E402  (for the pinned catalog URL)
import update_channel as uc                    # noqa: E402  (a fork publishes to its own catalog)

MARKETPLACE = REPO / "marketplace"
CATALOG = MARKETPLACE / "marketplace-catalog.json"
CATALOG_SIG = MARKETPLACE / "marketplace-catalog.json.sig"
SEED_FILE = REPO / "secrets" / "marketplace-signing-seed.hex"

# A fork's checkout (a valid fork.json at the root) publishes to ITS catalog, signed
# with ITS key, and only plugins built for its edition: hosts of the official edition
# refuse them, hosts of the fork take them as their own.
if (REPO / uc.FORK_ASSET_NAME).exists() and uc.read_fork_json(REPO) is None:
    # Publishing as the official edition from a fork whose identity is broken would
    # put the fork's plugins in a catalog its hosts cannot read: stop instead.
    sys.exit(f"ERROR: {uc.FORK_ASSET_NAME} is not a valid fork identity "
             f"({uc.fork_doc_problem(uc.read_json(REPO / uc.FORK_ASSET_NAME, 64 * 1024))}); see FORK-RULES.md")
_FORK = uc.read_fork_json(REPO)
_EDITION = uc.edition_of(_FORK) if _FORK else uc.OFFICIAL_EDITION
_PINNED_MKT_KEY = _FORK["marketplace"]["pubkey"] if _FORK else getattr(dev_server, "_MARKETPLACE_PUBKEY_HEX", "")

# Public URL base for the plugin assets, derived from the platform's pinned catalog
# URL (…/<branch>/marketplace/marketplace-catalog.json → …/<branch>/marketplace).
_CATALOG_URL = _FORK["marketplace"]["catalog"] if _FORK else dev_server._MARKETPLACE_CATALOG_URL
if not _CATALOG_URL:
    sys.exit("ERROR: _MARKETPLACE_CATALOG_URL is empty in dev_server.py — configure the marketplace first.")
BASE = _CATALOG_URL.rsplit("/", 1)[0]
# Branch the raw URL points at (…/<owner>/<repo>/<branch>/marketplace/…) — the push
# must target this branch so the raw URLs resolve.
try:
    _URL_BRANCH = _CATALOG_URL.split("/", 6)[5]
except Exception:
    _URL_BRANCH = None


def _seed() -> bytes:
    env = os.environ.get("LUMEN_MARKETPLACE_SIGNING_KEY", "").strip()
    if env:
        seed_hex = env
    elif SEED_FILE.exists():
        seed_hex = SEED_FILE.read_text(encoding="utf-8").strip()
    else:
        sys.exit(f"ERROR: no signing seed. Set LUMEN_MARKETPLACE_SIGNING_KEY or create "
                 f"{SEED_FILE.relative_to(REPO)}.")
    problem = bpr.seed_problem(seed_hex, _PINNED_MKT_KEY)
    if problem:
        sys.exit(f"ERROR: {problem}.")
    seed = bytes.fromhex(seed_hex)
    return seed


def _plugin_folder(pid) -> Path:
    """marketplace/plugins/<pid>, refusing any id that is not one plain folder name of it
    (pathlib drops "." and resolves ".." lexically, so "." would name plugins/ itself)."""
    problem = bpr.id_problem(pid)
    if problem:
        sys.exit(f"ERROR: {problem}.")
    root = MARKETPLACE / "plugins"
    folder = root / pid
    if folder.name != pid or folder.resolve().parent != root.resolve():
        sys.exit(f"ERROR: plugin id {pid!r} does not name a folder inside {root}.")
    return folder


def _read_catalog_file(raw: bytes) -> dict:
    """Parse the catalog on disk; anything unreadable stops the run rather than being
    replaced by an empty catalog."""
    try:
        d = json.loads(raw.decode("utf-8"))
    except Exception:
        d = None
    serial = d.get("serial", 0) if isinstance(d, dict) else None
    if (not isinstance(d, dict) or not isinstance(d.get("plugins"), list)
            or not all(isinstance(e, dict) for e in d["plugins"])
            or isinstance(serial, bool) or not isinstance(serial, int) or serial < 0):
        sys.exit(f"ERROR: {CATALOG} is not a valid catalog (merge conflict, truncation?). "
                 "Restore it from git before publishing.")
    return d


def _load_catalog(seed: bytes | None = None) -> dict:
    """The catalog on disk; with a seed, its signature must also verify."""
    if not CATALOG.exists():
        return {"version": 1, "plugins": []}
    raw = CATALOG.read_bytes()
    d = _read_catalog_file(raw)
    if seed is not None:
        if not CATALOG_SIG.exists():
            sys.exit(f"ERROR: {CATALOG_SIG.name} is missing next to {CATALOG.name} "
                     "(partial write or deletion). Restore it from git, or re-issue it "
                     "with --resign if the catalog is intended.")
        try:
            sig = bytes.fromhex(CATALOG_SIG.read_text(encoding="utf-8").strip())
            ok = ed.verify(ed.publickey(seed), raw, sig)
        except ValueError:
            ok = False
        if not ok:
            sys.exit(f"ERROR: the signature of {CATALOG.name} does not match its content "
                     "(hand edit or partial write). Restore it from git, or re-issue it "
                     "with --resign if the edit is intended.")
    return d


_FRESHNESS_KEYS = ("serial", "issuedAt")
# Hosts fetch the catalog with a 1 MiB ceiling (dev_server._fetch_marketplace_catalog); stay under it.
_CATALOG_MAX_BYTES = 900 * 1024


def _published_catalog() -> dict:
    if not CATALOG.exists():
        return {}
    return _read_catalog_file(CATALOG.read_bytes())


def _write_signed_catalog(cat: dict, seed: bytes, force: bool = False) -> bool:
    """Sign and write the catalog. Every content change raises `serial` by one and
    stamps `issuedAt`: hosts refuse a catalog whose serial is lower than the highest
    they accepted (anti-rollback, dev_server._marketplace_check_serial). Nothing is
    rewritten when the content is unchanged (unless ``force``), so a re-run on an
    unchanged plugin still produces no git change. Returns True when written."""
    cat["plugins"].sort(key=lambda e: (e.get("placement") or "", e.get("id") or ""))
    prev = _published_catalog()
    body = {k: v for k, v in cat.items() if k not in _FRESHNESS_KEYS}
    if not force and prev and {k: v for k, v in prev.items() if k not in _FRESHNESS_KEYS} == body:
        return False
    serial = prev.get("serial", 0)
    serial = serial if isinstance(serial, int) and not isinstance(serial, bool) and serial >= 0 else 0
    issued = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    cat.clear()
    cat.update({"version": body.get("version", 1), "serial": serial + 1, "issuedAt": issued,
                **{k: v for k, v in body.items() if k != "version"}})
    raw = (json.dumps(cat, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if len(raw) > _CATALOG_MAX_BYTES:
        sys.exit(f"ERROR: the catalog would be {len(raw)} bytes; hosts read {_CATALOG_MAX_BYTES} at most "
                 "(shorten the CHANGELOG.md sections of the largest plugins).")
    CATALOG.write_bytes(raw)                                       # LF bytes: signed == published
    sig = ed.sign(seed, raw)
    CATALOG_SIG.write_text(sig.hex() + "\n", encoding="utf-8", newline="\n")
    if not ed.verify(ed.publickey(seed), raw, sig):
        sys.exit("ERROR: catalog self-verification failed after signing.")
    return True


def _entry(meta: dict, info: dict, recommended: bool, placement=None, published_at=None) -> dict:
    pid = meta["id"]
    placement = info.get("placement") or placement or meta.get("placement")
    return {
        "id": pid, "name": meta.get("name", pid), "placement": placement,
        "subtype": meta.get("subtype"), "description": meta.get("description", ""),
        "creator": meta.get("creator"), "icon": meta.get("icon"),
        "platformCompat": meta.get("platformCompat"),
        **({"edition": meta["edition"]} if meta.get("edition") else {}),
        "sandboxCapabilities": meta.get("sandboxCapabilities"),
        "latestVersion": info["version"],
        "assetUrl": f"{BASE}/plugins/{pid}/{info['zip']}",
        "sumsUrl": f"{BASE}/plugins/{pid}/SHA256SUMS",
        "sigUrl": f"{BASE}/plugins/{pid}/SHA256SUMS.sig",
        "sha256": info["sha256"],
        "recommended": recommended,
        **({"changelog": info["changelog"]} if info.get("changelog") else {}),
        **({"images": [{"url": f"{BASE}/plugins/{pid}/img-{n}.{ext}", "sha256": digest,
                        **({"caption": cap} if cap else {})}
                       for n, (ext, _data, digest, cap) in enumerate(info["images"])]} if info.get("images") else {}),
        **({"logo": {"url": f"{BASE}/plugins/{pid}/logo.{info['logo'][0]}", "sha256": info["logo"][2]}} if info.get("logo") else {}),
        **({"sections": info["sections"]} if info.get("sections") else {}),
        **({"publishedAt": published_at} if published_at else {}),
    }


def _git(*args) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=str(REPO), capture_output=True, text=True)


def _push(message: str) -> None:
    cur = _git("rev-parse", "--abbrev-ref", "HEAD").stdout.strip()
    if _URL_BRANCH and cur != _URL_BRANCH:
        print(f"⚠  current branch '{cur}' ≠ catalog URL branch '{_URL_BRANCH}'. The raw URLs "
              f"resolve on '{_URL_BRANCH}', so publishing on '{cur}' won't be live until merged.")
    _git("add", "--", "marketplace")
    st = _git("diff", "--cached", "--quiet", "--", "marketplace")
    if st.returncode == 0:
        print("• nothing changed (deterministic re-sign) — already up to date, no commit.")
        return
    # Pathspec: commit ONLY marketplace/, never whatever else is staged in the index.
    c = _git("commit", "-m", message, "--", "marketplace")
    if c.returncode != 0:
        sys.exit(f"ERROR: git commit failed:\n{c.stderr or c.stdout}")
    p = _git("push", "origin", cur)
    if p.returncode != 0:
        sys.exit(f"ERROR: git push failed:\n{p.stderr or p.stdout}")
    print(f"✓ pushed to origin/{cur} — LIVE at {_CATALOG_URL}")


def edition_problem(declared, edition: str | None = None) -> str | None:
    """A catalog only carries plugins of its own edition: the official one plugins
    that declare no `edition` (or "official"), a fork's plugins that declare
    `"edition": "fork_<name>"`. Anything else would land on the wrong hosts."""
    edition = _EDITION if edition is None else edition
    got = uc.OFFICIAL_EDITION if declared is None else declared
    if not uc.valid_edition(got):
        return f'plugin.json "edition" {declared!r} is not "official" or "fork_<name>"'
    if got != edition:
        return (f'plugin.json "edition" is {got!r} but this checkout publishes to the {edition!r} '
                f'catalog (set "edition": "{edition}"' + (')' if edition != uc.OFFICIAL_EDITION
                                                          else ' or remove the field)'))
    return None


def publish(plugin_dir: Path, recommended_arg, push: bool, allow_same_version: bool = False) -> None:
    src = plugin_dir.resolve()
    meta_path = src / "plugin.json"
    if not meta_path.is_file():
        sys.exit(f"ERROR: no plugin.json in {src}")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    if not isinstance(meta, dict):
        sys.exit(f"ERROR: {meta_path} is not a JSON object.")
    pid = meta.get("id")
    if not pid:
        sys.exit("ERROR: plugin.json has no 'id'.")
    problem = edition_problem(meta.get("edition"))
    if problem:
        sys.exit(f"ERROR: {problem}.")
    out = _plugin_folder(pid)
    problem = bpr.version_problem(meta.get("version") or "0.0.0")
    if problem:
        sys.exit(f"ERROR: {problem}.")
    problem = bpr.changelog_problem(src, meta.get("version") or "0.0.0")
    if problem:
        sys.exit(f"ERROR: {problem}.")
    placement = meta.get("placement") or src.parent.name
    if placement not in dev_server.PLUGIN_PLACEMENTS:
        sys.exit(f"ERROR: placement {placement!r} is not one of {', '.join(dev_server.PLUGIN_PLACEMENTS)}.")
    seed = _seed()
    cat = _load_catalog(seed)

    # Build beside the published folder and swap afterwards: a plugin.json that fails
    # to build must not leave the catalog pointing at a folder that is gone.
    building = out.with_name(pid + ".building")
    shutil.rmtree(building, ignore_errors=True)
    try:
        info = bpr.build(src, building, seed.hex())
        (building / "catalog-entry.json").unlink(missing_ok=True)
        for n, (ext, data, _digest, _cap) in enumerate(info.get("images") or []):
            (building / f"img-{n}.{ext}").write_bytes(data)       # the catalog serves its own copy of each picture
        if info.get("logo"):
            (building / f"logo.{info['logo'][0]}").write_bytes(info["logo"][1])
    except BaseException:
        shutil.rmtree(building, ignore_errors=True)
        raise
    if info.get("placement", placement) != placement:
        shutil.rmtree(building, ignore_errors=True)
        sys.exit("ERROR: the built package disagrees with the placement of the plugin folder.")
    existing = next((e for e in cat["plugins"] if e.get("id") == pid), None)
    if (existing is not None and not allow_same_version
            and existing.get("latestVersion") == info["version"] and existing.get("sha256") != info["sha256"]):
        # A host offers an update only for a HIGHER version: this package would replace the
        # published bytes under the same number and no installed copy would ever get it.
        shutil.rmtree(building, ignore_errors=True)
        sys.exit(f"ERROR: {pid} {info['version']} is already published with different content. Raise the "
                 "version in plugin.json and add its CHANGELOG.md section (or pass --allow-same-version "
                 "to replace the published bytes anyway: no installed copy will update).")
    shutil.rmtree(out, ignore_errors=True)
    building.rename(out)

    if recommended_arg is not None:
        rec = recommended_arg == "true"
    elif existing is not None:
        rec = bool(existing.get("recommended", True))
    else:
        rec = True
    # The date a version was published is the day it first was: re-signing an unchanged
    # package keeps it, a new version (or other bytes) takes today's date.
    if (existing is not None and existing.get("publishedAt") and existing.get("latestVersion") == info["version"]
            and existing.get("sha256") == info["sha256"]):
        published_at = existing["publishedAt"]
    else:
        published_at = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    cat["plugins"] = [e for e in cat["plugins"] if e.get("id") != pid] + [_entry(meta, info, rec, placement, published_at)]
    if _write_signed_catalog(cat, seed):
        print(f"  catalog serial {cat['serial']} issued {cat['issuedAt']}")

    verb = "updated" if existing else "added"
    print(f"✓ {pid} v{info['version']} packaged + {verb} in catalog "
          f"({len(cat['plugins'])} plugins, recommended={rec})")
    if push:
        _push(f"marketplace: publish {pid} v{info['version']}")
    else:
        print("Prepared (not pushed). Re-run with --push to go live, or:\n"
              "  git add marketplace && git commit -m \"marketplace: publish " + pid + "\" && git push")


def remove(pid: str, push: bool) -> None:
    folder = _plugin_folder(pid)
    seed = _seed()
    cat = _load_catalog(seed)
    if not any(e.get("id") == pid for e in cat["plugins"]):
        sys.exit(f"ERROR: '{pid}' is not in the catalog.")
    cat["plugins"] = [e for e in cat["plugins"] if e.get("id") != pid]
    shutil.rmtree(folder, ignore_errors=True)
    _write_signed_catalog(cat, seed)
    print(f"✓ {pid} removed from catalog ({len(cat['plugins'])} plugins left)")
    if push:
        _push(f"marketplace: unpublish {pid}")
    else:
        print("Prepared (not pushed). Re-run with --push to go live.")


def resign(push: bool) -> None:
    """Re-issue the catalog unchanged under the next serial (e.g. to supersede a
    catalog that must no longer be accepted)."""
    seed = _seed()
    cat = _load_catalog()
    _write_signed_catalog(cat, seed, force=True)
    print(f"✓ catalog re-signed: serial {cat['serial']}, issued {cat['issuedAt']} ({len(cat['plugins'])} plugins)")
    if push:
        _push(f"marketplace: re-sign catalog (serial {cat['serial']})")
    else:
        print("Prepared (not pushed). Re-run with --push to go live.")


def main() -> None:
    ap = argparse.ArgumentParser(description="Publish (or unpublish) a plugin to the signed marketplace.")
    ap.add_argument("plugin_dir", nargs="?", help="path to the plugin folder (contains plugin.json)")
    ap.add_argument("--remove", metavar="ID", help="unpublish a plugin by id instead of publishing")
    ap.add_argument("--resign", action="store_true",
                    help="re-sign the unchanged catalog under the next serial")
    ap.add_argument("--recommended", choices=["true", "false"], default=None,
                    help="preselect in the first-run picker (default: keep existing / true for new)")
    ap.add_argument("--allow-same-version", action="store_true",
                    help="replace the published package of a version whose content changed (no host will update)")
    ap.add_argument("--push", action="store_true", help="commit + push marketplace/ so it goes live")
    args = ap.parse_args()

    if args.resign:
        resign(args.push)
    elif args.remove:
        remove(args.remove, args.push)
    elif args.plugin_dir:
        publish(Path(args.plugin_dir), args.recommended, args.push, args.allow_same_version)
    else:
        ap.error("provide a plugin folder to publish, or --remove <id>.")


if __name__ == "__main__":
    main()
