"""Update channel and platform edition (web 1.98.0).

A Lumen3D host follows ONE update source, its *channel*:

* ``official`` (the default) — releases of the official repository, signed with the
  key pinned in ``dev_server.py:_RELEASE_PUBKEY_HEX``, plugins from the official
  signed catalog.
* ``fork`` — releases of a GitHub fork, signed with the fork's own key, plugins from
  the fork's own signed catalog. The operator picks it in the admin Updates tab.

A fork identifies itself with a ``fork.json`` at the root of its repository, shipped
inside its release zip and attached to the release (covered by the signed
SHA256SUMS)::

    {"schema": "lumen-fork/1", "name": "monlab", "repo": "owner/lumen3D",
     "base": "1.98.0", "releasePubkey": "<64 hex>",
     "marketplace": {"catalog": "https://…/marketplace-catalog.json", "pubkey": "<64 hex>"}}

The code installed on a host carries an *edition*: ``official`` or
``fork_<name>``. It is read from ``version.json`` (stamped by tools/build_release.py),
else from a ``fork.json`` at the root (a fork's checkout), else ``official``. The
platform shows its version as ``<web>`` on the official edition and
``<web>-fork_<name>`` on a fork: the same number on both sides can be two different
programs. A plugin declares the edition it was built for in ``plugin.json#edition``
(absent = ``official``); a plugin of another edition is incompatible unless the
operator forced it (:func:`edition_ok`).

The operator's choice lives in ``api/update-channel.json`` (never shipped, never
touched by an update). ``pending`` is true from the moment the operator switches
until the full reinstall from the new source has completed: while it is set, the
next update is FORCED (whatever the version numbers say), every file is rewritten
and the files the previous release shipped that the new one lacks are removed.

Frozen core: :data:`FROZEN_SPEC` lists the files and regions a fork must never
modify (updater, signature checks, compat and edition gates, plugin trust, CSP).
tools/build_release.py publishes their hashes as a release asset
(``lumen3d-frozen-<version>.json``); the Updates tab compares a fork's asset with
the official one of the fork's base version and warns about every difference;
tools/check_fork_contract.py runs the same comparison in a fork's CI. A region is
the text between two marker lines ``LUMEN-FROZEN-BEGIN <name>`` and
``LUMEN-FROZEN-END <name>`` (any comment syntax). See FORK-RULES.md.

Twin of the `channel` region of api/_admin_lib.php: same file format, same rules, same vectors
(tests/edition-vector.json, tests/fork-doc-vector.json).

LUMEN-FROZEN: this whole file is part of the frozen core.
"""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

FORK_SCHEMA = "lumen-fork/1"
CHANNEL_SCHEMA = "lumen-update-channel/1"
FROZEN_SCHEMA = "lumen-frozen/1"
OFFICIAL_REPO = "nutchaxo/lumen3D"
OFFICIAL_EDITION = "official"
CHANNEL_FILE_NAME = "update-channel.json"
EDITION_OVERRIDES_FILE_NAME = "plugin-edition-overrides.json"
FROZEN_ASSET_PREFIX = "lumen3d-frozen-"
FORK_ASSET_NAME = "fork.json"

# A fork name becomes part of a version string and of a plugin's `edition`: lower
# case letters, digits and inner dashes, 1 to 32 characters.
_NAME_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$")
_EDITION_RE = re.compile(r"^(?:official|fork_[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?)$")
_HEX64_RE = re.compile(r"^[0-9a-f]{64}$")
_VERSION_RE = re.compile(r"^\d{1,4}\.\d{1,5}\.\d{1,6}$")
# GitHub's own limits: owner 1–39 of [A-Za-z0-9-], repository 1–100 of [A-Za-z0-9._-].
_OWNER_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")
_REPO_NAME_RE = re.compile(r"^[A-Za-z0-9._-]{1,100}$")


# ── Repository and identity ──────────────────────────────────────────────────

def parse_repo(text) -> str | None:
    """``https://github.com/owner/repo`` (``.git``, a trailing slash or a
    ``/tree/…`` tail accepted), ``github.com/owner/repo`` or ``owner/repo`` →
    ``owner/repo``; anything else → None. Only github.com is a fork source."""
    if not isinstance(text, str):
        return None
    s = text.strip()
    if len(s) > 300:
        return None
    m = re.match(r"^(?:https://)?(?:www\.)?github\.com/(.+)$", s, re.IGNORECASE)
    if m:
        s = m.group(1)
    elif "://" in s or s.lower().startswith(("http:", "git@")):
        return None
    parts = [p for p in s.split("/") if p != ""]
    if len(parts) < 2:
        return None
    owner, repo = parts[0], parts[1]
    if len(parts) > 2 and parts[2] not in ("tree", "releases", "blob"):
        return None
    if repo.lower().endswith(".git"):
        repo = repo[:-4]
    if not _OWNER_RE.match(owner) or not _REPO_NAME_RE.match(repo) or repo in (".", ".."):
        return None
    return f"{owner}/{repo}"


def same_repo(a, b) -> bool:
    """GitHub repository names are case-insensitive."""
    return isinstance(a, str) and isinstance(b, str) and a.lower() == b.lower()


def is_official_repo(repo) -> bool:
    return same_repo(repo, OFFICIAL_REPO)


def valid_name(name) -> bool:
    return isinstance(name, str) and bool(_NAME_RE.match(name))


def valid_edition(edition) -> bool:
    return isinstance(edition, str) and bool(_EDITION_RE.match(edition))


def valid_hex64(value) -> bool:
    return isinstance(value, str) and bool(_HEX64_RE.match(value))


def fork_doc_problem(doc) -> str | None:
    """None when ``doc`` is a well-formed fork identity, else a short code.

    The marketplace block is required: a fork that has no catalog of its own would
    leave its hosts with no plugin source at all once the official plugins are
    incompatible."""
    if not isinstance(doc, dict):
        return "not_an_object"
    if doc.get("schema") != FORK_SCHEMA:
        return "bad_schema"
    if not valid_name(doc.get("name")):
        return "bad_name"
    repo = doc.get("repo")
    if not isinstance(repo, str) or parse_repo(repo) != repo:
        return "bad_repo"
    if is_official_repo(repo):
        return "official_repo"
    base = doc.get("base")
    if not isinstance(base, str) or not _VERSION_RE.match(base):
        return "bad_base"
    if not valid_hex64(doc.get("releasePubkey")):
        return "bad_release_pubkey"
    mk = doc.get("marketplace")
    if not isinstance(mk, dict):
        return "bad_marketplace"
    cat = mk.get("catalog")
    if not isinstance(cat, str) or not cat.startswith("https://") or len(cat) > 500 or any(c.isspace() for c in cat):
        return "bad_marketplace_catalog"
    if not valid_hex64(mk.get("pubkey")):
        return "bad_marketplace_pubkey"
    return None


def fork_identity(doc: dict) -> dict:
    """The fields of a valid fork document that a host pins, nothing else."""
    return {
        "schema": FORK_SCHEMA,
        "name": doc["name"],
        "repo": doc["repo"],
        "base": doc["base"],
        "releasePubkey": doc["releasePubkey"],
        "marketplace": {"catalog": doc["marketplace"]["catalog"],
                        "pubkey": doc["marketplace"]["pubkey"]},
    }


def same_identity(a, b) -> bool:
    """Two fork documents name the same fork with the same keys. ``base`` may move
    (a fork that merged a newer official release keeps its identity)."""
    if fork_doc_problem(a) or fork_doc_problem(b):
        return False
    return (a["name"] == b["name"] and same_repo(a["repo"], b["repo"])
            and a["releasePubkey"] == b["releasePubkey"]
            and a["marketplace"]["catalog"] == b["marketplace"]["catalog"]
            and a["marketplace"]["pubkey"] == b["marketplace"]["pubkey"])


def edition_of(doc) -> str:
    return f"fork_{doc['name']}"


def key_fingerprint(hex64: str) -> str:
    """What the operator compares with the fork's author: the first 32 hex digits
    of the key itself, grouped by four (``9635 e20b …``)."""
    h = (hex64 or "").lower()[:32]
    return " ".join(h[i:i + 4] for i in range(0, len(h), 4))


def read_json(path: Path, limit: int = 1 << 20):
    try:
        with open(path, "rb") as f:
            raw = f.read(limit + 1)
        if len(raw) > limit:
            return None
        return json.loads(raw.decode("utf-8"))
    except (OSError, ValueError, UnicodeDecodeError):
        return None


def read_fork_json(root: Path) -> dict | None:
    doc = read_json(Path(root) / FORK_ASSET_NAME, 64 * 1024)
    return doc if doc is not None and fork_doc_problem(doc) is None else None


def installed_edition(root: Path) -> str:
    """Edition of the code installed under ``root``: version.json (release
    installs) → fork.json (a fork's checkout) → official."""
    vj = read_json(Path(root) / "version.json", 8 << 20)
    if isinstance(vj, dict) and valid_edition(vj.get("edition")):
        return vj["edition"]
    doc = read_fork_json(root)
    return edition_of(doc) if doc else OFFICIAL_EDITION


def display_version(web, edition) -> str | None:
    """``1.98.0`` on the official edition, ``1.98.0-fork_monlab`` on a fork."""
    if not web:
        return web
    return web if not edition or edition == OFFICIAL_EDITION else f"{web}-{edition}"


# ── Plugin edition gate ──────────────────────────────────────────────────────

def edition_ok(platform_edition, plugin_edition, forced: bool = False) -> tuple[bool, str]:
    """May a plugin built for ``plugin_edition`` run on ``platform_edition``?

    Absent plugin edition = ``official``. A malformed one is incompatible
    (fail-closed). An unknown platform edition (a static host without
    version.json) leaves the gate inert, like the version gate. ``forced`` = the
    operator accepted this plugin on this edition (see the overrides store)."""
    if platform_edition is None:
        return True, "platform edition unknown — gate disabled"
    plugin_edition = OFFICIAL_EDITION if plugin_edition is None else plugin_edition
    if not valid_edition(plugin_edition):
        return False, f'unreadable edition "{plugin_edition}"'
    if not valid_edition(platform_edition):
        return True, "platform edition unreadable — gate disabled"
    if plugin_edition == platform_edition:
        return True, "same edition"
    if forced:
        return True, f"built for {plugin_edition}, forced by the operator on {platform_edition}"
    return False, f"built for {plugin_edition}, platform is {platform_edition}"


def override_valid(row, platform_edition: str, content_hash: str | None) -> bool:
    """An operator override holds for the exact plugin bytes it was given for, on
    the edition it was given on: a later update of the plugin, or another switch
    of the platform, asks again."""
    return (isinstance(row, dict) and row.get("platformEdition") == platform_edition
            and isinstance(row.get("hash"), str) and content_hash is not None
            and row["hash"] == content_hash)


# ── Channel store ────────────────────────────────────────────────────────────

def default_channel() -> dict:
    return {"schema": CHANNEL_SCHEMA, "channel": "official", "pending": False}


def channel_problem(doc) -> str | None:
    if not isinstance(doc, dict) or doc.get("schema") != CHANNEL_SCHEMA:
        return "bad_schema"
    ch = doc.get("channel")
    if ch == "official":
        return None
    if ch != "fork":
        return "bad_channel"
    fork = doc.get("fork")
    if fork_doc_problem(fork):
        return "bad_fork"
    return None


def load_channel(path: Path) -> dict:
    """The operator's channel; a missing or damaged file reads as official (the
    installed code still updates from somewhere it can verify)."""
    doc = read_json(path, 256 * 1024)
    if doc is None or channel_problem(doc):
        return default_channel()
    doc["pending"] = doc.get("pending") is True
    return doc


def make_fork_channel(identity: dict, previous: dict, at: str, keep_plugins: bool) -> dict:
    return {"schema": CHANNEL_SCHEMA, "channel": "fork", "fork": fork_identity(identity),
            "pending": True, "switchedAt": at, "keepPlugins": bool(keep_plugins),
            "previous": _previous_of(previous)}


def make_official_channel(previous: dict, at: str) -> dict:
    return {"schema": CHANNEL_SCHEMA, "channel": "official", "pending": True,
            "switchedAt": at, "previous": _previous_of(previous)}


def _previous_of(doc: dict) -> dict | None:
    """What a cancelled switch goes back to (one level, no chain)."""
    if not isinstance(doc, dict):
        return None
    out = {k: v for k, v in doc.items() if k != "previous"}
    out["pending"] = False
    return out if channel_problem(out) is None else None


def expected_edition(channel: dict) -> str:
    return edition_of(channel["fork"]) if channel.get("channel") == "fork" else OFFICIAL_EDITION


# ── Frozen core ──────────────────────────────────────────────────────────────

FROZEN_SPEC = {
    # Whole files: a fork never edits them.
    "files": [
        "update_channel.py",
        "ed25519_pure.py",
        "api/_bootstrap.php",
        "api/_html_server.php",
        "api/plugins.php",
        "_serve.php",
        "router.php",
        "DATA_WEB/.htaccess",
        "js/core/compat.js",
        "js/core/plugin-trust.js",
        "js/core/plugin-sandbox.js",
        "js/core/plugin-registry.js",
    ],
    # Regions of the two big server files, between LUMEN-FROZEN markers.
    "regions": {
        "dev_server.py": ["pinned-keys", "channel", "csp", "compat", "plugin-trust",
                          "update-source", "release-verify", "marketplace-verify",
                          "update-apply"],
        "api/_admin_lib.php": ["pinned-keys", "channel", "compat", "plugin-trust",
                               "marketplace-verify", "update-apply"],
    },
}

_MARK_RE = re.compile(r"LUMEN-FROZEN-(BEGIN|END)\s+([a-z0-9-]+)")


def _normalized(raw: bytes) -> bytes:
    """Hash input: line endings unified, so a checkout with autocrlf and a release
    zip agree on the same text."""
    return raw.replace(b"\r\n", b"\n")


def frozen_regions(text: str) -> dict:
    """{name: text between its markers} for every well-formed region. A region
    opened twice, closed without being opened, or never closed is left out (it
    then reads as missing, i.e. modified)."""
    out, open_at, broken = {}, {}, set()
    lines = text.split("\n")
    for i, line in enumerate(lines):
        m = _MARK_RE.search(line)
        if not m:
            continue
        kind, name = m.group(1), m.group(2)
        if kind == "BEGIN":
            if name in open_at or name in out:
                broken.add(name)
            open_at[name] = i
        else:
            if name not in open_at:
                broken.add(name)
                continue
            start = open_at.pop(name)
            if name not in out:
                out[name] = "\n".join(lines[start + 1:i])
    for name in list(open_at) + list(broken):
        out.pop(name, None)
    return out


def frozen_units(root: Path, spec: dict = FROZEN_SPEC) -> dict:
    """{unit: sha256 | None}: ``path`` for a whole file, ``path#region`` for a
    region. None = the file or the region is absent."""
    root = Path(root)
    units = {}
    for rel in spec.get("files", []):
        p = root / rel
        try:
            units[rel] = hashlib.sha256(_normalized(p.read_bytes())).hexdigest()
        except OSError:
            units[rel] = None
    for rel, names in spec.get("regions", {}).items():
        try:
            text = _normalized((root / rel).read_bytes()).decode("utf-8")
        except (OSError, UnicodeDecodeError):
            text = None
        regions = frozen_regions(text) if text is not None else {}
        for name in names:
            body = regions.get(name)
            units[f"{rel}#{name}"] = (hashlib.sha256(body.encode("utf-8")).hexdigest()
                                      if body is not None else None)
    return units


def frozen_manifest(root: Path, version: str, edition: str) -> dict:
    return {"schema": FROZEN_SCHEMA, "version": version, "edition": edition,
            "units": frozen_units(root)}


def frozen_manifest_lies(root: Path, manifest: dict) -> list:
    """Units a release's own frozen manifest describes falsely for the tree it ships
    (``root``, the staged release). Only the units of the official spec are computed:
    a manifest naming other paths cannot make the host read them."""
    actual = frozen_units(root)
    declared = manifest.get("units") or {}
    return sorted(k for k, v in declared.items() if k in actual and actual[k] != v)


def frozen_manifest_problem(doc) -> str | None:
    if not isinstance(doc, dict) or doc.get("schema") != FROZEN_SCHEMA:
        return "bad_schema"
    units = doc.get("units")
    if not isinstance(units, dict) or len(units) > 500:
        return "bad_units"
    for k, v in units.items():
        if not isinstance(k, str) or len(k) > 200 or not (v is None or valid_hex64(v)):
            return "bad_units"
    return None


def frozen_diff(official: dict, fork: dict) -> dict:
    """Units of the OFFICIAL manifest the fork changed. The list of units is the
    official one: a fork cannot shorten it by editing its own spec."""
    o_units = official.get("units") or {}
    f_units = fork.get("units") or {}
    modified, missing = [], []
    for unit in sorted(o_units):
        ov = o_units[unit]
        if unit not in f_units or f_units[unit] is None:
            if ov is not None:
                missing.append(unit)
        elif f_units[unit] != ov:
            modified.append(unit)
    return {"modified": modified, "missing": missing,
            "clean": not modified and not missing}
