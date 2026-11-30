"""A reused release output directory keeps neither a stale signature nor stale packs.

Run: py tests/test_audit_f62_release_reuse.py
"""
import os
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools import build_release  # noqa: E402


def _newest_version():
    vs = [m.group(1) for p in (ROOT / "changelog").glob("changelog_*.md")
          for m in [re.fullmatch(r"changelog_(\d+\.\d+\.\d+)\.md", p.name)] if m]
    return max(vs, key=lambda v: tuple(map(int, v.split("."))))


class ReusedOutDir(unittest.TestCase):
    def _run(self, out, extra):
        argv = ["build_release.py", "--version", _newest_version(), "--out", str(out)] + extra
        env = {k: v for k, v in os.environ.items() if k != "LUMEN_SIGNING_KEY"}
        with mock.patch.object(sys, "argv", argv), \
                mock.patch.dict(os.environ, env, clear=True), \
                mock.patch.object(build_release, "build_pipeline_pack", return_value=True):
            return build_release.main()

    def test_unsigned_rebuild_drops_old_signature_and_stale_packs(self):
        if not list((ROOT / "assets" / "pipeline").glob("lumen3d-pipeline-leger-*.zip")):
            self.skipTest("SKIP: no light pipeline pack built in assets/pipeline")
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            self.assertEqual(self._run(out, ["--sign-seed-hex", "11" * 32]), 0)
            self.assertTrue((out / "SHA256SUMS.sig").is_file())
            (out / "lumen3d-pipeline-leger-0.0.1.zip").write_bytes(b"old")
            (out / "lumen3d-pipeline-complet-0.0.1.zip").write_bytes(b"old")
            self.assertEqual(self._run(out, []), 0)
            self.assertFalse((out / "SHA256SUMS.sig").exists())
            sums = (out / "SHA256SUMS").read_text(encoding="utf-8")
            self.assertNotIn("0.0.1", sums)
            self.assertIn("lumen3d-pipeline-leger-", sums)
            self.assertFalse((out / "lumen3d-pipeline-leger-0.0.1.zip").exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
