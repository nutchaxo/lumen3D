#!/usr/bin/env python3
"""Build the Lumen3D web release artifact: lumen3d-web-<version>.zip.

Packs the runtime files of the web platform from an explicit allowlist —
anything not listed is excluded, so new repo content (docs, tooling, data)
never leaks into a release by accident. A ``version.json`` manifest with a
per-file sha256 map is generated at the zip root, and a ``SHA256SUMS`` file
(sha256sum format) is written next to the zip.

Usage:
    python tools/build_release.py --version 1.5.0 --out dist [--commit <sha>]
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))

ROOT_FILES = (
    "index.html",
    "explorer.html",
    "viewer.html",
    "compare.html",
    "2d.html",
    "admpan.html",
    "about.html",
    "legal.html",   # legal notices page (footer link) — was missing → 404
    "page.html",    # custom-page host (page.html?slug=…) for the page builder — was missing → 404
    "404.html",     # branded not-found page, answered with status 404 by every backend
    "dev_server.py",
    "fast_server.py",
    "ed25519_pure.py",  # vendored release-signature verifier (updater authenticity)
    "upload_staging.py",  # dataset import staging engine (admin Import tab)
    "dataset_migrations.py",  # dataset format upgrades engine (admin Data updates tab)
    "dataset_integrity.py",  # read-only dataset check-up (admin Data integrity tab)
    "format5.py",  # format 5 arithmetic and layouts, shared by m005 and the pipeline
    "update_channel.py",  # update channel + platform edition (official / a fork), frozen core
    "dataset_trash.py",  # dataset trash, 60-day retention (admin Datasets tab Delete button)
    "DATA_WEB/.htaccess",  # execution ban for the published tree (see the file's header)
    "router.php",
    "_serve.php",     # Apache HTML entry (nonce-CSP) — rewritten to by the root .htaccess
    ".htaccess",      # routes *.html → _serve.php on Apache
    "start.bat",
    "LICENCE",
)

ROOT_DIRS = ("css", "js", "lang", "assets", "changelog", "api", "config")

# The notes of every version, as ONE release asset. A host that skipped releases
# shows the notes of each version it is about to absorb from this file — one
# download, no GitHub API call per version (the release body only carries the
# newest changelog, and a version that was never tagged has no body at all).
RELEASE_NOTES_ASSET = "lumen3d-release-notes.json"
CHANGELOG_NAME_RE = re.compile(r"^changelog_(\d+\.\d+\.\d+)\.md$")


def build_release_notes(version: str) -> bytes:
    """Every changelog at the flat level (changelog/archive is history that predates
    the release pipeline), newest first, as the JSON the admin panel reads."""
    versions = []
    for path in (REPO_ROOT / "changelog").iterdir():
        m = CHANGELOG_NAME_RE.match(path.name)
        if not m or not path.is_file():
            continue
        text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
        if not text.strip():
            continue
        versions.append((tuple(int(x) for x in m.group(1).split(".")), m.group(1), text))
    versions.sort(reverse=True)
    doc = {
        "schema": 1,
        "product": "lumen3d-web",
        "latest": version,
        "versions": [{"version": v, "markdown": text} for _, v, text in versions],
    }
    return (json.dumps(doc, ensure_ascii=False, indent=0) + "\n").encode("utf-8")

# Runtime state written by the admin API on the deployed host — shipping it
# would overwrite live credentials/config on update.
API_RUNTIME_STATE = frozenset(
    {
        "config.json",
        "admin_credential.json",
        "stats.json",
        "disabled-plugins.json",
        "quarantined-plugins.json",
        "plugin-trust.json",  # operator approvals — never ship (would pre-approve plugins)
        "trusted-proxies.json",       # the host's own reverse-proxy list
        "release-notes-cache.json",
        # PHP runtime caches / locks (also refused by the api/ allowlist below, named
        # here so the list documents every state file the backends write)
        ".catalog-cache.json",
        ".plugin-hash-cache.json",
        ".update.lock",
        ".update-pending.json",
        ".stale-recovery.json",
    }
)
# Runtime directories under api/ (PHP sessions, login throttle, file locks, page drafts, page version histories).
API_RUNTIME_DIRS = frozenset({".sessions", ".bruteforce", ".locks", ".telemetry", "page-drafts", "page-versions"})

API_SHIPPED_FILES = frozenset({".htaccess", "ca-bundle.pem", "code-manifest.json"})

EXCLUDED_DIR_NAMES = frozenset({"__pycache__"})
EXCLUDED_FILE_NAMES = frozenset({".DS_Store", "Thumbs.db", ".htaccess.lumen-backup"})
# Sources a PHP update parks beside the live ones (never part of a release).
EXCLUDED_SUFFIXES = frozenset({".pyc", ".lumen-old", ".lumen-new", ".lumen-backup"})

# DOS timestamps run 1980-01-01 .. 2107-12-31.
ZIP_DATE_MIN = (1980, 1, 1, 0, 0, 0)
ZIP_DATE_MAX = (2107, 12, 31, 23, 59, 58)


def is_excluded(rel_path):
    """Return True if a path (relative to repo root) is filtered out."""
    if any(part in EXCLUDED_DIR_NAMES for part in rel_path.parts[:-1]):
        return True
    if rel_path.name in EXCLUDED_FILE_NAMES or rel_path.suffix in EXCLUDED_SUFFIXES:
        return True
    if rel_path.parts[0] == "api" and len(rel_path.parts) > 2 and rel_path.parts[1] in API_RUNTIME_DIRS:
        return True
    if rel_path.parts[0] == "api":
        # Explicit allowlist: the PHP entry points, the directory's .htaccess and the CA
        # bundle. Anything else under api/ is runtime state of the host that built it
        # (drafts, migration markers, a future state file) and must never ship.
        if (len(rel_path.parts) != 2
                or not (rel_path.suffix == ".php" or rel_path.name in API_SHIPPED_FILES)
                or rel_path.name in API_RUNTIME_STATE):
            return True
    # App-store model: bundled plugins are NOT shipped in the release — they are
    # installed on demand from the signed marketplace (first-run picker). js/modules/
    # itself stays (installs land there); every plugin folder + the stale discovery
    # manifest are dropped so a fresh install starts plugin-less.
    parts = rel_path.parts
    if len(parts) >= 4 and parts[0] == "js" and parts[1] == "modules" and parts[2] in ("tools", "channels", "shaders", "studio"):
        return True
    if parts[:2] == ("js", "modules") and rel_path.name == "manifest.json":
        return True
    # White-label config: ship the neutral DEFAULTS (config/defaults/**) + the empty
    # generated theme.css (avoids a pre-first-save 404), but NEVER the operator/IRIBHM
    # config data (instance.json / theme.json / legal.json / pages/*) — a fresh install
    # must start neutral and get its identity from the setup wizard.
    if parts[0] == "config":
        if parts[:2] == ("config", "defaults") or rel_path.name == "theme.css":
            return False
        return True
    return False


def collect_files(root):
    """Resolve the allowlist to a sorted list of (arcname, absolute path).

    Fails hard if an allowlisted root file or directory is missing — a
    release without one of them would be broken.
    """
    selected = {}
    missing = []

    for name in ROOT_FILES:
        path = root / name
        if path.is_file():
            selected[name] = path
        else:
            missing.append(name)

    for dirname in ROOT_DIRS:
        directory = root / dirname
        if not directory.is_dir():
            missing.append(dirname + "/")
            continue
        for path in directory.rglob("*"):
            if not path.is_file():
                continue
            rel = path.relative_to(root)
            if not is_excluded(rel):
                selected[rel.as_posix()] = path

    if missing:
        raise SystemExit(
            "ERROR: allowlisted runtime entries missing from repo: "
            + ", ".join(missing)
        )
    return sorted(selected.items())


def build_pipeline_pack(version):
    """Regenerate assets/pipeline/ so the shipped processing pack matches this build.

    Only the LIGHT edition goes into the web release — the complete one carries a
    Python runtime (~70 MB) and is attached to the GitHub release separately (see
    tools/build_pipeline_bundle.py --full). Stale packs for other versions are
    dropped so a release never carries two.

    The pack is named after the PIPELINE version, not `version` (the platform's) —
    that is passed only so the pack records which release it shipped with.
    """
    import subprocess

    out_dir = REPO_ROOT / "assets" / "pipeline"
    if out_dir.is_dir():
        for stale in out_dir.glob("lumen3d-pipeline-*.zip"):
            stale.unlink()

    builder = REPO_ROOT / "tools" / "build_pipeline_bundle.py"
    proc = subprocess.run([sys.executable, str(builder), "--out", str(out_dir),
                           "--platform-version", version],
                          capture_output=True, text=True, cwd=str(REPO_ROOT))
    if proc.returncode != 0:
        print("ERROR: pipeline pack build failed")
        print(proc.stdout + proc.stderr)
        return False

    built = sorted(out_dir.glob("lumen3d-pipeline-leger-*.zip"))
    if len(built) != 1:
        print(f"ERROR: pipeline pack build left {len(built)} light pack(s) in "
              f"assets/pipeline/, expected exactly 1")
        return False
    print(f"OK: {built[0].relative_to(REPO_ROOT).as_posix()} "
          f"({built[0].stat().st_size} bytes)")
    return True


def sha256_hex(data):
    """sha256 hex digest of a bytes payload."""
    return hashlib.sha256(data).hexdigest()


def _release_timestamp():
    """SOURCE_DATE_EPOCH (the commit time, set by CI) keeps two builds of one commit
    byte-identical; without it, the build time."""
    return _release_moment().strftime("%Y-%m-%dT%H:%M:%SZ")


def _release_moment():
    """The release moment (UTC): SOURCE_DATE_EPOCH, else now."""
    epoch = os.environ.get("SOURCE_DATE_EPOCH", "").strip()
    if not epoch.isdigit():
        return datetime.now(timezone.utc)
    # timedelta arithmetic: fromtimestamp() refuses far-future values on Windows
    return datetime(1970, 1, 1, tzinfo=timezone.utc) + timedelta(seconds=int(epoch))


def zip_entry_date():
    """DOS date of every zip entry = the release moment, clamped to the DOS range.

    It must differ from one release to the next: since PHP 8.0 ZipArchive::extractTo
    restores each entry's mtime, and opcache (validate_timestamps=1) treats a file as
    unchanged when its mtime equals the cached one. A constant date made every update
    install files whose mtime matched the previous release's, so the old bytecode
    stayed in use for good. Two builds of one commit (same SOURCE_DATE_EPOCH) stay
    byte-identical."""
    try:
        m = _release_moment()
        date = (m.year, m.month, m.day, m.hour, m.minute, m.second - m.second % 2)  # DOS: 2 s steps
    except (ValueError, OverflowError):
        return ZIP_DATE_MAX   # beyond year 9999
    return min(max(date, ZIP_DATE_MIN), ZIP_DATE_MAX)


def build_version_manifest(version, commit, file_hashes, edition="official"):
    """Serialize version.json (covers every zip file except itself)."""
    manifest = {
        "component": "lumen3d-web",
        "web": version,
        "edition": edition,
        "tag": f"v{version}",
        "released": _release_timestamp(),
        "commit": commit,
        "files": file_hashes,
    }
    return json.dumps(manifest, indent=2, sort_keys=True) + "\n"


def write_zip(zip_path, entries):
    """Write sorted (arcname, bytes) entries; every entry carries the release moment."""
    entry_date = zip_entry_date()
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for arcname, data in entries:
            info = zipfile.ZipInfo(arcname, date_time=entry_date)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, data)


# ── Per-page JS bundling (request-count reduction) ──────────────────────────
# The platform ships as ~25-35 separate classic <script> files per page (no dev
# bundler by design). On hosts with aggressive per-IP request rate limiting that
# burst returns HTTP 429 and the page's JS never loads (e.g. the viewer stuck on
# "Loading dataset"). At RELEASE time only, we concatenate each classic page's
# LOCAL app scripts (js/… except js/vendor/…) into a single js/bundle/<page>.js and
# rewrite the page to load that one file — cutting ~35 requests to ~3 (bundle + the
# shared vendor libs). This changes nothing at dev time (the repo keeps separate
# files) and preserves semantics: top-level `const` in a classic script lands in the
# shared global lexical scope whether the scripts are separate or concatenated, and
# the 3 nonce-reading scripts (colorblind/plugin-registry/plugin-sandbox) capture
# document.currentScript.nonce — so the bundle <script> carries nonce="{{CSP_NONCE}}".
# admpan.html is EXCLUDED (its ESM module graph cannot be concatenated).
BUNDLE_PAGES = (
    "index.html", "explorer.html", "viewer.html", "compare.html",
    "2d.html", "about.html", "legal.html", "page.html", "404.html",
)
# Scripts whose whole point is to run early in <head>: concatenating them into the
# end-of-body bundle would defeat them.
BUNDLE_EXCLUDED = frozenset({"js/core/theme-boot.js"})
_SCRIPT_TAG_RE = re.compile(
    r'[ \t]*<script\b(?P<attrs>[^>]*?)\bsrc="(?P<src>[^"]+)"(?P<rest>[^>]*)>\s*</script>[ \t]*\n?',
    re.IGNORECASE,
)


def bundle_pages(by_name):
    """Rewrite each classic page to load one concatenated bundle instead of many
    <script> tags. Mutates and returns the {arcname: bytes} map. Vendor libs and
    module scripts are left untouched; a page is skipped if anything looks unsafe."""
    for page in BUNDLE_PAGES:
        html_bytes = by_name.get(page)
        if html_bytes is None:
            continue
        text = html_bytes.decode("utf-8")
        local = []   # (match, arcname) for bundle-able local scripts, in order
        for m in _SCRIPT_TAG_RE.finditer(text):
            tag = m.group(0)
            if "type=module" in tag.replace(" ", "").replace('"', "").lower():
                continue  # never concatenate ESM
            src = m.group("src")
            arc = src.split("?", 1)[0]
            if (arc.startswith("js/") and not arc.startswith("js/vendor/")
                    and arc not in BUNDLE_EXCLUDED):
                local.append((m, arc))
        if len(local) < 3:
            continue  # not worth a bundle
        parts, ok = [], True
        for _, arc in local:
            data = by_name.get(arc)
            if data is None:
                ok = False
                break
            parts.append(("\n/* " + arc + " */\n").encode("utf-8") + data)
        if not ok:
            continue
        bundle = b"\n;\n".join(parts)
        digest8 = sha256_hex(bundle)[:10]
        bundle_arc = "js/bundle/" + page[:-5] + ".js"
        by_name[bundle_arc] = bundle
        # Rebuild the HTML: drop every bundled tag, insert one bundle tag where the
        # first bundled script was (after the vendor libs, preserving load order).
        bundle_tag = ('<script src="' + bundle_arc + "?v=" + digest8
                      + '" nonce="{{CSP_NONCE}}"></script>\n')
        pieces, idx, inserted = [], 0, False
        for m, _ in local:
            pieces.append(text[idx:m.start()])
            if not inserted:
                pieces.append(bundle_tag)
                inserted = True
            idx = m.end()
        pieces.append(text[idx:])
        by_name[page] = "".join(pieces).encode("utf-8")
        print(f"    bundled {page}: {len(local)} scripts -> 1 ({len(bundle)} bytes)")
    return by_name


# Local css/js reference in an HTML doc: href="css/…" / src="js/…" (optional ./,
# optional existing ?query). Vendor + bundle refs are handled specially in the
# callback (kept as-is). config/theme.css never matches (starts with "config/").
_ASSET_REF_RE = re.compile(
    r'(?P<attr>\b(?:href|src))="(?P<path>(?:\./)?(?:css|js)/[^"]+?)"',
    re.IGNORECASE,
)
# Static ESM specifier: from|import "./x.js" / "../y.mjs" (optional existing query).
_ESM_IMPORT_RE = re.compile(
    r'(?P<pre>\b(?:from|import)\s+["\'])(?P<spec>\.{1,2}/[^"\'?]+\.m?js)(?:\?[^"\']*)?(?P<post>["\'])'
)


def stamp_asset_versions(by_name, version):
    """Stamp ?v=<version> onto every local css/js URL in HTML AND onto the admin
    ESM import specifiers, so a version bump changes every asset URL. Without this,
    the .htaccess long-cache (max-age=604800) freezes stale css/js for up to a week
    after an update — the exact reason a fresh release showed the OLD admin editor
    and an OLD stylesheet. Hand-maintained ?v= strings on individual tags kept
    drifting out of date; this makes busting automatic and total per release.

    Skips js/vendor/** (SRI + immutable → keep the bare URL) and js/bundle/**
    (already content-hashed by bundle_pages). config/theme.css is untouched (the
    server busts it by mtime so operator theme edits show immediately)."""
    tag = "?v=" + version

    def _repl_html(m):
        attr, path = m.group("attr"), m.group("path")
        base = path.split("?", 1)[0]
        low = base.lower()
        if low.startswith(("js/vendor/", "./js/vendor/", "js/bundle/", "./js/bundle/")):
            return m.group(0)
        if not low.endswith((".css", ".js", ".mjs")):
            return m.group(0)
        return f'{attr}="{base}{tag}"'

    html_n = imp_n = 0
    for arc in list(by_name.keys()):
        if arc.endswith(".html"):
            try:
                text = by_name[arc].decode("utf-8")
                new = _ASSET_REF_RE.sub(_repl_html, text)
                if new != text:
                    by_name[arc] = new.encode("utf-8")
                    html_n += 1
            except Exception:
                pass
        elif arc.endswith(".js") and (arc == "js/pages/admpan.js" or arc.startswith("js/pages/admin/")):
            # The admin is ESM (not bundled): its import graph is invisible to the
            # HTML, so version each relative specifier here or the imports stay cached.
            try:
                text = by_name[arc].decode("utf-8")
                new = _ESM_IMPORT_RE.sub(lambda m: m.group("pre") + m.group("spec") + tag + m.group("post"), text)
                if new != text:
                    by_name[arc] = new.encode("utf-8")
                    imp_n += 1
            except Exception:
                pass
    print(f"    stamped ?v={version} on {html_n} HTML docs + {imp_n} admin ESM modules")
    return by_name


# The release version a server knows about itself. The shipped api/_admin_lib.php and
# dev_server.py carry a placeholder in a checkout ("unstamped": every stale-code check
# is skipped); the build replaces it with the version, so a host whose files are newer
# than the code it executes (stale opcache, parked *.lumen-new, a server never
# restarted) can say so. Each file holds the placeholder exactly once, or the build fails.
CODE_VERSION_PLACEHOLDER = "@@LUMEN_CODE_VERSION@@"
CODE_VERSION_FILES = ("api/_admin_lib.php", "dev_server.py")


def stamp_code_version(by_name, version):
    """Replace the placeholder by `version` in every file of CODE_VERSION_FILES.
    Raises ValueError unless the placeholder is found exactly once in each file and
    the stamped bytes then hold the version in its place (and no placeholder)."""
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError(f"malformed version {version!r}")
    # The host reads its files' version from the newest changelog it holds; a stamp
    # that differs would make every PHP host report (and refuse plugin installs) as stale.
    shipped = [tuple(int(x) for x in m.groups()) for m in
               (re.fullmatch(r"changelog/changelog_(\d+)\.(\d+)\.(\d+)\.md", arc) for arc in by_name) if m]
    if shipped and ".".join(map(str, max(shipped))) != version:
        raise ValueError(f"newest shipped changelog is {'.'.join(map(str, max(shipped)))}, not {version}")
    marker = CODE_VERSION_PLACEHOLDER.encode("utf-8")
    for arc in CODE_VERSION_FILES:
        data = by_name.get(arc)
        if data is None:
            raise ValueError(f"{arc} is not part of the release")
        n = data.count(marker)
        if n != 1:
            raise ValueError(f"{arc}: code-version placeholder found {n} times (expected exactly 1)")
        stamped = data.replace(marker, version.encode("utf-8"))
        if marker in stamped or stamped.count(version.encode("utf-8")) < 1:
            raise ValueError(f"{arc}: code-version stamp did not take")
        by_name[arc] = stamped
    print(f"    stamped code version {version} in {len(CODE_VERSION_FILES)} files")
    return by_name


CODE_MANIFEST = "api/code-manifest.json"


def build_code_manifest(by_name, version):
    """Add api/code-manifest.json: the sha256 of every shipped PHP entry point (api/*.php
    and root-level *.php except install.php, which an update never touches), taken AFTER
    stamping. A host reads it (api/_code_probe.php) to tell which file an update did not
    write. The manifest does not list itself. Raises ValueError when nothing was hashed."""
    files = {}
    for arc, data in by_name.items():
        parts = arc.split("/")
        if not arc.endswith(".php") or arc == "install.php" or len(parts) > 2:
            continue
        if len(parts) == 2 and parts[0] != "api":
            continue
        files[arc] = sha256_hex(data)
    if not any(a.startswith("api/") for a in files):
        raise ValueError("no api/*.php to hash into the code manifest")
    by_name[CODE_MANIFEST] = json.dumps(
        {"version": version, "files": dict(sorted(files.items()))},
        sort_keys=True, separators=(",", ":")).encode("utf-8")
    print(f"    code manifest: {len(files)} PHP files")
    return by_name


def main():
    parser = argparse.ArgumentParser(description="Build the Lumen3D web release zip.")
    parser.add_argument("--version", required=True, help="platform version X.Y.Z")
    parser.add_argument("--out", required=True, help="output directory")
    parser.add_argument("--commit", default=None, help="git commit sha to record")
    parser.add_argument("--sign-seed-hex", default=None,
                        help="Ed25519 private seed (64 hex chars) to sign SHA256SUMS; "
                             "falls back to the LUMEN_SIGNING_KEY env var")
    parser.add_argument("--require-signature", action="store_true",
                        help="fail when no signing seed is available (CI release builds)")
    args = parser.parse_args()

    if not re.fullmatch(r"\d+\.\d+\.\d+", args.version):
        print(f"ERROR: malformed version {args.version!r} (expected X.Y.Z)")
        return 1

    changelog = REPO_ROOT / "changelog" / f"changelog_{args.version}.md"
    if not changelog.is_file() or not changelog.read_text(encoding="utf-8").strip():
        print(f"ERROR: missing or empty changelog for {args.version}: {changelog}")
        return 1

    # The downloadable processing pack is a BUILT artifact, not repo content: it is
    # regenerated here so a release can never ship one stale relative to the pipeline
    # scripts it packages. It lands under assets/ (already allowlisted) and is picked
    # up by the collect_files() walk below, so no allowlist entry is needed.
    if not build_pipeline_pack(args.version):
        return 1

    files = collect_files(REPO_ROOT)

    # A fork's checkout carries fork.json at its root: the release ships it (the
    # updater checks it against the identity the operator confirmed), is stamped with
    # the fork's edition, and attaches it as an asset covered by SHA256SUMS. A
    # malformed fork.json is refused: shipping it would strand every host of the fork.
    import update_channel as uc
    fork_path = REPO_ROOT / uc.FORK_ASSET_NAME
    fork_doc = None
    if fork_path.exists():
        fork_doc = uc.read_json(fork_path, 64 * 1024)
        problem = uc.fork_doc_problem(fork_doc)
        if problem:
            print(f"ERROR: {uc.FORK_ASSET_NAME} is not a valid fork identity ({problem}); see FORK-RULES.md")
            return 1
        files.append((uc.FORK_ASSET_NAME, fork_path))
        files.sort()
    edition = uc.edition_of(fork_doc) if fork_doc else uc.OFFICIAL_EDITION

    # Load every file into memory, then bundle each classic page's scripts (this
    # rewrites the page HTML and adds js/bundle/<page>.js) BEFORE hashing, so
    # version.json covers the shipped (bundled) bytes.
    by_name = {arcname: path.read_bytes() for arcname, path in files}
    bundle_pages(by_name)
    # Cache-bust: stamp ?v=<version> on every local css/js URL + admin ESM import
    # so the .htaccess long-cache can never serve stale admin/CSS after an update.
    stamp_asset_versions(by_name, args.version)
    try:
        stamp_code_version(by_name, args.version)
        build_code_manifest(by_name, args.version)
    except ValueError as e:
        print(f"ERROR: {e}")
        return 1

    file_hashes = {arc: sha256_hex(data) for arc, data in by_name.items()}
    entries = list(by_name.items())
    entries.append(
        (
            "version.json",
            build_version_manifest(args.version, args.commit, file_hashes, edition).encode(
                "utf-8"
            ),
        )
    )
    entries.sort(key=lambda entry: entry[0])

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    # A reused output directory must not keep the checksums or signature of an
    # earlier build: an unsigned run would otherwise leave a signature that no
    # longer matches the new SHA256SUMS.
    for leftover in ("SHA256SUMS", "SHA256SUMS.sig"):
        (out_dir / leftover).unlink(missing_ok=True)
    zip_name = f"lumen3d-web-{args.version}.zip"
    zip_path = out_dir / zip_name
    write_zip(zip_path, entries)

    zip_digest = sha256_hex(zip_path.read_bytes())

    # The processing packs ride as their own release assets so the admin panel can
    # offer a newer pipeline without a platform update. They are covered by the same
    # SHA256SUMS the signature protects — an asset nobody can verify is one nobody
    # should download. The light pack is copied out of the release tree; a complete
    # pack, built beforehand, is picked up wherever it already sits in out_dir.
    light_packs = sorted((REPO_ROOT / "assets" / "pipeline").glob("lumen3d-pipeline-leger-*.zip"))
    light_names = {built.name for built in light_packs}
    for stale in out_dir.glob("lumen3d-pipeline-leger-*.zip"):
        if stale.name not in light_names:
            stale.unlink()
    for built in light_packs:
        shutil.copy2(built, out_dir / built.name)
    # Packs are named after the pipeline version; only those of the version being
    # shipped are summed, so a pack left by an earlier build is never published.
    pack_versions = {built.stem.split("lumen3d-pipeline-leger-", 1)[1] for built in light_packs}
    packs = []
    for candidate in sorted(out_dir.glob("lumen3d-pipeline-*.zip"), key=lambda p: p.name):
        if any(candidate.stem.endswith("-" + v) for v in pack_versions):
            packs.append(candidate)
        else:
            print(f"WARNING: skipping {candidate.name}: not built for pipeline "
                  f"{', '.join(sorted(pack_versions))}")

    # The release notes ride beside the packs and are covered by the same signed
    # SHA256SUMS: display-only, but nothing an updater fetches goes unverified.
    notes_bytes = build_release_notes(args.version)
    (out_dir / RELEASE_NOTES_ASSET).write_bytes(notes_bytes)

    lines = [f"{zip_digest}  {zip_name}\n"]
    for pack in packs:
        digest = sha256_hex(pack.read_bytes())
        lines.append(f"{digest}  {pack.name}\n")
        print(f"    asset {pack.name} ({pack.stat().st_size} bytes)")
    lines.append(f"{sha256_hex(notes_bytes)}  {RELEASE_NOTES_ASSET}\n")
    print(f"    asset {RELEASE_NOTES_ASSET} ({len(notes_bytes)} bytes)")

    # The frozen core of this source tree (update_channel.FROZEN_SPEC): the official
    # release publishes it so a host can tell how far a fork drifted from it, a fork's
    # release publishes its own so the two can be compared before switching.
    frozen_name = f"{uc.FROZEN_ASSET_PREFIX}{args.version}.json"
    frozen_bytes = (json.dumps(uc.frozen_manifest(REPO_ROOT, args.version, edition),
                               indent=2, sort_keys=True) + "\n").encode("utf-8")
    for stale in out_dir.glob(f"{uc.FROZEN_ASSET_PREFIX}*.json"):
        stale.unlink()
    (out_dir / frozen_name).write_bytes(frozen_bytes)
    lines.append(f"{sha256_hex(frozen_bytes)}  {frozen_name}\n")
    print(f"    asset {frozen_name} ({len(frozen_bytes)} bytes)")
    missing_units = [u for u, h in uc.frozen_units(REPO_ROOT).items() if h is None]
    if missing_units:
        print("ERROR: frozen-core units missing from this tree (marker removed or file absent): "
              + ", ".join(missing_units))
        return 1
    stale_fork = out_dir / uc.FORK_ASSET_NAME
    stale_fork.unlink(missing_ok=True)
    if fork_doc:
        fork_bytes = fork_path.read_bytes()
        stale_fork.write_bytes(fork_bytes)
        lines.append(f"{sha256_hex(fork_bytes)}  {uc.FORK_ASSET_NAME}\n")
        print(f"    asset {uc.FORK_ASSET_NAME} (edition {edition})")
    sums_bytes = "".join(lines).encode("utf-8")
    sums_path = out_dir / "SHA256SUMS"
    sums_path.write_bytes(sums_bytes)

    print(f"OK: {zip_path} ({len(entries)} files, {zip_path.stat().st_size} bytes)")
    print(f"    sha256 {zip_digest}")

    # Release authenticity (L7): sign the SHA256SUMS bytes with the Ed25519 seed
    # (hex) from --sign-seed-hex or the LUMEN_SIGNING_KEY env var. The detached
    # signature (hex) is written next to the zip and uploaded as SHA256SUMS.sig; the
    # updater/install.php verify it against their pinned public key before applying.
    seed_hex = (args.sign_seed_hex or os.environ.get("LUMEN_SIGNING_KEY") or "").strip()
    if seed_hex:
        try:
            import ed25519_pure as ed
        except Exception as e:
            print(f"ERROR: cannot import ed25519_pure to sign: {e}")
            return 1
        if not re.fullmatch(r"[0-9a-fA-F]{64}", seed_hex):
            print("ERROR: signing seed must be 64 hex chars (32-byte Ed25519 seed)")
            return 1
        seed = bytes.fromhex(seed_hex)
        sig = ed.sign(seed, sums_bytes)
        (out_dir / "SHA256SUMS.sig").write_text(sig.hex() + "\n", encoding="utf-8", newline="\n")
        pub = ed.publickey(seed).hex()
        print(f"    signed SHA256SUMS (Ed25519); public key {pub}")
    elif args.require_signature:
        print("ERROR: --require-signature but no signing seed (LUMEN_SIGNING_KEY unset) - "
              "refusing to build an unsigned release.")
        return 1
    else:
        print("    NOTE: no signing seed (LUMEN_SIGNING_KEY unset) — release is unsigned.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
