"""Plugin packaging guards: download cap, seed rule, catalog signature presence. Offline."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))
import dev_server
import tools.build_plugin_release as bpr
import tools.publish_plugin as pub


def _plugin(root: Path, blob: int) -> Path:
    d = root / "studio" / "demo-plugin"
    d.mkdir(parents=True)
    (d / "plugin.json").write_text(json.dumps(
        {"id": "demo-plugin", "name": "Demo", "version": "1.0.0", "placement": "studio"}), encoding="utf-8")
    (d / "index.js").write_text("// demo\n", encoding="utf-8")
    if blob:
        (d / "big.wasm").write_bytes(os.urandom(blob))
    return d


class PluginTools(unittest.TestCase):
    def test_zip_over_download_cap_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = _plugin(Path(tmp), dev_server._MARKETPLACE_MAX_ZIP + 1024 * 1024)
            out = Path(tmp) / "out"
            with self.assertRaises(SystemExit) as cm:
                bpr.build(d, out, None)
            self.assertIn("download", str(cm.exception))
            self.assertEqual(list(out.glob("*.zip")), [])

    def test_small_zip_builds(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = _plugin(Path(tmp), 1024)
            info = bpr.build(d, Path(tmp) / "out", None)
            self.assertEqual(info["placement"], "studio")

    def test_build_uses_seed_problem(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = _plugin(Path(tmp), 0)
            with self.assertRaises(SystemExit) as cm:
                bpr.build(d, Path(tmp) / "out", "abcd")
            self.assertIn(bpr.seed_problem("abcd"), str(cm.exception))

    def test_missing_catalog_signature_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            cat = Path(tmp) / "marketplace-catalog.json"
            cat.write_text(json.dumps({"version": 1, "serial": 1, "plugins": []}), encoding="utf-8")
            old = (pub.CATALOG, pub.CATALOG_SIG)
            pub.CATALOG, pub.CATALOG_SIG = cat, Path(tmp) / "marketplace-catalog.json.sig"
            try:
                with self.assertRaises(SystemExit) as cm:
                    pub._load_catalog(b"\x01" * 32)
                self.assertIn("missing", str(cm.exception))
                pub._load_catalog()  # no seed: read-only load stays allowed
            finally:
                pub.CATALOG, pub.CATALOG_SIG = old


if __name__ == "__main__":
    unittest.main()
