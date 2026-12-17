#!/usr/bin/env python3
"""Check that a fork of Lumen3D kept the frozen core intact (FORK-RULES.md).

    python tools/check_fork_contract.py                 # compare with the official release of fork.json "base"
    python tools/check_fork_contract.py --against F     # compare with a lumen3d-frozen-<version>.json on disk
    python tools/check_fork_contract.py --warn-only     # report, exit 0 anyway

What it checks, in this order:

1. ``fork.json`` at the root is a valid fork identity (on the official repository,
   where there is none, the check only proves every frozen unit is present).
2. Every unit of the frozen core (``update_channel.FROZEN_SPEC``: whole files, and
   the regions between ``LUMEN-FROZEN-BEGIN/END`` markers) has exactly the hash it
   has in the OFFICIAL release the fork is based on. That reference is downloaded
   from the official repository's release ``v<base>`` and authenticated with the
   official release key; the list of units is the official one, so shortening
   FROZEN_SPEC in a fork changes nothing.
3. Every plugin under ``js/modules/`` declares the fork's edition (a plugin without
   ``"edition"`` is an official one: the fork's hosts would refuse it).

Exit 0 = contract kept; 1 = something to fix; 2 = the reference could not be read.
Run it in the fork's CI next to the test suite: a host shows the same differences
to its operator, in red, before switching to the fork.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import ed25519_pure as ed        # noqa: E402
import update_channel as uc      # noqa: E402

_API = "https://api.github.com"
_UA = {"User-Agent": "lumen3d-fork-contract"}


def _official_key() -> str:
    text = (ROOT / "dev_server.py").read_text(encoding="utf-8")
    m = re.search(r'^_RELEASE_PUBKEY_HEX\s*=\s*"([0-9a-fA-F]{64})"', text, re.MULTILINE)
    if not m:
        raise SystemExit("ERROR: the official release key is not pinned in dev_server.py (frozen core damaged).")
    return m.group(1).lower()


def _get(url: str, limit: int = 1 << 20) -> bytes:
    req = urllib.request.Request(url, headers=_UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read(limit + 1)
    if len(data) > limit:
        raise OSError(f"{url}: body over {limit} bytes")
    return data


def _official_reference(base: str) -> dict:
    rel = json.loads(_get(f"{_API}/repos/{uc.OFFICIAL_REPO}/releases/tags/v{base}").decode("utf-8"))
    assets = {a.get("name"): a.get("browser_download_url") for a in rel.get("assets") or []
              if isinstance(a, dict)}
    for need in ("SHA256SUMS", "SHA256SUMS.sig"):
        if need not in assets:
            raise OSError(f"official release v{base} has no {need}")
    sums_raw = _get(assets["SHA256SUMS"])
    sig_txt = _get(assets["SHA256SUMS.sig"], 4096).decode("ascii", "replace").strip()
    if not re.fullmatch(r"[0-9a-fA-F]{128}", sig_txt) or not ed.verify_hex(_official_key(), sums_raw, sig_txt):
        raise OSError(f"official release v{base}: SHA256SUMS signature does not verify")
    name = f"{uc.FROZEN_ASSET_PREFIX}{base}.json"
    sums = {}
    for line in sums_raw.decode("utf-8", "replace").splitlines():
        parts = line.split()
        if len(parts) == 2:
            sums[parts[1].lstrip("*")] = parts[0].lower()
    if name not in assets or name not in sums:
        raise OSError(f"official release v{base} publishes no {name} (released before 1.98.0?)")
    raw = _get(assets[name], 256 * 1024)
    if hashlib.sha256(raw).hexdigest() != sums[name]:
        raise OSError(f"{name}: sha256 does not match the signed SHA256SUMS")
    doc = json.loads(raw.decode("utf-8"))
    if uc.frozen_manifest_problem(doc):
        raise OSError(f"{name} is malformed")
    return doc


def _plugin_editions(edition: str) -> list[str]:
    bad = []
    modules = ROOT / "js" / "modules"
    for meta_path in sorted(modules.glob("*/*/plugin.json")):
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            bad.append(f"{meta_path.parent.relative_to(ROOT).as_posix()}: plugin.json unreadable")
            continue
        declared = meta.get("edition") if isinstance(meta, dict) else None
        if (declared or uc.OFFICIAL_EDITION) != edition:
            bad.append(f"{meta_path.parent.relative_to(ROOT).as_posix()}: edition "
                       f"{declared or 'official (absent)'} — expected {edition}")
    return bad


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--against", help="a lumen3d-frozen-<version>.json to compare with (no network)")
    ap.add_argument("--warn-only", action="store_true", help="report differences, exit 0")
    ap.add_argument("--json", action="store_true", help="print the report as JSON")
    args = ap.parse_args()

    report = {"edition": uc.OFFICIAL_EDITION, "problems": [], "modified": [], "missing": [], "plugins": []}
    fork_path = ROOT / uc.FORK_ASSET_NAME
    fork = None
    if fork_path.exists():
        fork = uc.read_json(fork_path, 64 * 1024)
        problem = uc.fork_doc_problem(fork)
        if problem:
            report["problems"].append(f"fork.json is not a valid fork identity: {problem}")
            fork = None
    if fork:
        report["edition"] = uc.edition_of(fork)
        report["base"] = fork["base"]

    local = uc.frozen_manifest(ROOT, fork["base"] if fork else "local", report["edition"])
    absent = [u for u, h in local["units"].items() if h is None]
    if absent:
        report["problems"].append("frozen units absent from this tree: " + ", ".join(absent))

    if fork or args.against:
        try:
            if args.against:
                reference = json.loads(Path(args.against).read_text(encoding="utf-8"))
                if uc.frozen_manifest_problem(reference):
                    raise OSError(f"{args.against} is not a frozen-core manifest")
            else:
                reference = _official_reference(fork["base"])
        except Exception as e:
            print(f"ERROR: cannot read the official reference: {e}")
            return 2
        diff = uc.frozen_diff(reference, local)
        report["modified"], report["missing"] = diff["modified"], diff["missing"]
        if fork:
            report["plugins"] = _plugin_editions(report["edition"])

    failed = bool(report["problems"] or report["modified"] or report["missing"] or report["plugins"])
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print(f"Edition: {report['edition']}" + (f" (base {report['base']})" if report.get("base") else ""))
        for p in report["problems"]:
            print(f"  ✗ {p}")
        for u in report["modified"]:
            print(f"  ✗ frozen unit MODIFIED: {u}")
        for u in report["missing"]:
            print(f"  ✗ frozen unit REMOVED: {u}")
        for p in report["plugins"]:
            print(f"  ✗ plugin of another edition: {p}")
        print("Contract kept." if not failed else
              "Contract broken: see FORK-RULES.md (undo the change, or move it to an extension point).")
    return 1 if failed and not args.warn_only else 0


if __name__ == "__main__":
    sys.exit(main())
