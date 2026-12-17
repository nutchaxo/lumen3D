"""The frozen core is hashed the same way by both backends.

update_channel.frozen_units (Python: build_release.py, check_fork_contract.py, the
updater) and lumen_ch_frozen_units (PHP updater) must agree on every unit of this
tree, on CRLF copies of it, and on broken markers; frozen_manifest_lies must name
exactly the units a manifest describes falsely, in both.

Run: python tests/test_frozen_units_twins.py
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import update_channel as uc  # noqa: E402


def _find_php():
    for cand in ("php", r"C:\php-portable\php.exe"):
        p = shutil.which(cand) or (cand if os.path.isfile(cand) else None)
        if p:
            return p
    return None


PHP = _find_php()

PHP_SCRIPT = r"""<?php
require $argv[1] . '/api/_admin_lib.php';
$root = $argv[2];
$manifest = json_decode(file_get_contents($argv[3]), true);
echo json_encode(['units' => lumen_ch_frozen_units($root),
                  'lies' => lumen_ch_frozen_manifest_lies($root, $manifest)]);
"""


def _tree_copy(dst: Path, crlf: bool = False) -> None:
    files = set(uc.FROZEN_SPEC["files"]) | set(uc.FROZEN_SPEC["regions"])
    for rel in files:
        src = ROOT / rel
        if not src.is_file():
            continue
        d = dst / rel
        d.parent.mkdir(parents=True, exist_ok=True)
        raw = src.read_bytes()
        if crlf:
            raw = raw.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
        d.write_bytes(raw)


class FrozenTwins(unittest.TestCase):
    def setUp(self):
        self.work = Path(tempfile.mkdtemp(prefix="lumen-frozen-"))

    def tearDown(self):
        shutil.rmtree(self.work, ignore_errors=True)

    def php(self, root: Path, manifest: dict) -> dict:
        mf = self.work / "manifest.json"
        mf.write_text(json.dumps(manifest), encoding="utf-8")
        sf = self.work / "run.php"
        sf.write_text(PHP_SCRIPT, encoding="utf-8")
        r = subprocess.run([PHP, "-d", "display_errors=stderr", str(sf), str(ROOT), str(root), str(mf)],
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        return json.loads(r.stdout[r.stdout.index("{"):])

    def test_spec_twins(self):
        """The PHP constants list the same units as update_channel.FROZEN_SPEC."""
        if not PHP:
            self.skipTest("SKIP: php not available")
        out = self.php(ROOT, {"units": {}})
        self.assertEqual(sorted(out["units"]), sorted(uc.frozen_units(ROOT)))

    def test_same_hashes(self):
        if not PHP:
            self.skipTest("SKIP: php not available")
        for crlf in (False, True):
            tree = self.work / ("crlf" if crlf else "lf")
            _tree_copy(tree, crlf)
            py = uc.frozen_units(tree)
            self.assertTrue(all(py.values()), [k for k, v in py.items() if v is None])
            self.assertEqual(self.php(tree, {"units": {}})["units"], py, "crlf" if crlf else "lf")
            self.assertEqual(py, uc.frozen_units(ROOT), "line endings do not change a hash")

    def test_broken_markers_and_lies(self):
        tree = self.work / "t"
        _tree_copy(tree)
        honest = uc.frozen_units(tree)
        p = tree / "dev_server.py"
        text = p.read_text(encoding="utf-8")
        # A region opened twice reads as missing; an edited one as another hash.
        p.write_text(text.replace("# LUMEN-FROZEN-BEGIN csp", "# LUMEN-FROZEN-BEGIN csp\n# LUMEN-FROZEN-BEGIN csp", 1)
                     .replace("def _verify_release_signature(", "def _verify_release_signature(  ", 1), encoding="utf-8")
        (tree / "js" / "core" / "compat.js").write_text("// changed\n", encoding="utf-8")
        now = uc.frozen_units(tree)
        self.assertIsNone(now["dev_server.py#csp"])
        self.assertNotEqual(now["dev_server.py#release-verify"], honest["dev_server.py#release-verify"])
        manifest = {"schema": uc.FROZEN_SCHEMA, "units": dict(honest, **{"../../secret": "0" * 64})}
        lies = uc.frozen_manifest_lies(tree, manifest)
        self.assertEqual(lies, ["dev_server.py#csp", "dev_server.py#release-verify", "js/core/compat.js"])
        self.assertEqual(uc.frozen_manifest_lies(tree, {"units": now}), [], "a truthful manifest")
        if PHP:
            out = self.php(tree, manifest)
            self.assertEqual(out["units"], now)
            self.assertEqual(out["lies"], lies)


if __name__ == "__main__":
    unittest.main()
