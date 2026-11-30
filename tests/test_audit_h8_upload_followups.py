"""Re-plan, discard race, tmp names and control characters in upload_staging."""
import hashlib
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import upload_staging as us  # noqa: E402


def sha(b):
    return hashlib.sha256(b).hexdigest()


class Case(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen-upload-h8-"))
        us.configure(self.tmp)
        us.ensure_dirs()

    def tearDown(self):
        us.configure(Path(ROOT))
        shutil.rmtree(self.tmp, ignore_errors=True)

    def plan_file(self, rel, size):
        res = us.plan([{"type": "3d", "folder": "DS", "files": [{"path": rel, "size": size}]}])
        return res["datasets"][0] if "datasets" in res else res

    def test_control_characters_refused(self):
        self.assertIsNone(us.classify_path("live", "bricks/t0/lod0/c0/pack_0.bin\n") and
                          us._safe_rel("bricks/t0/lod0/c0/pack_0.bin\n"))
        self.assertIsNone(us._safe_rel("bricks/t0/lod0/c0/pack_0.bin\n"))
        self.assertIsNone(us._safe_rel("download/a.txt\r"))
        self.assertIsNone(us.classify_path("live", "bricks/t0/lod0/c0/pack_0.bin\n"))

    def test_replan_smaller_converges(self):
        rel = "bricks/lod0/c0/pack_00.bin"
        d = self.plan_file(rel, 30)
        fid = d["files"][0]["fileId"]
        st, _ = us.write_chunk("3d", "DS", rel, 0, b"A" * 30, sha(b"A" * 30), fid)
        self.assertEqual(st, 200)
        d = self.plan_file(rel, 20)
        self.assertFalse(us.staged_file_path("3d", "DS", rel).exists())
        fid = d["files"][0]["fileId"]
        blob = b"B" * 20
        st, pl = us.write_chunk("3d", "DS", rel, 0, blob, sha(blob), fid)
        self.assertEqual(st, 200, pl)
        st, pl = us.finalize_file("3d", "DS", rel, None)
        self.assertEqual(st, 200, pl)
        self.assertEqual(us.staged_file_path("3d", "DS", rel).stat().st_size, 20)

    def test_replan_zero_over_stale_bytes(self):
        rel = "bricks/lod0/c0/pack_00.bin"
        d = self.plan_file(rel, 30)
        us.write_chunk("3d", "DS", rel, 0, b"A" * 30, sha(b"A" * 30), d["files"][0]["fileId"])
        self.plan_file(rel, 0)
        self.assertEqual(us.staged_file_path("3d", "DS", rel).stat().st_size, 0)

    def test_late_chunk_after_discard_leaves_nothing(self):
        rel = "bricks/lod0/c0/pack_00.bin"
        d = self.plan_file(rel, 10)
        ds = us.staging_dataset_dir("3d", "DS")
        dest = us.staged_file_path("3d", "DS", rel)
        us.discard_dataset("3d", "DS")
        us._write_at(dest, 0, b"Z" * 10)
        us._drop_orphan_chunk_file("3d", "DS", dest)
        self.assertFalse(dest.exists())
        self.assertFalse(ds.exists())

    def test_tmp_names(self):
        for n in (".lumen-tmp-x", ".tmp-abc123def456", ".tmp-cred-1"):
            self.assertTrue(us._is_tmp_name(n), n)
        for n in (".tmp-xyz", ".htaccess", ".tmp-abc123def4567"):
            self.assertFalse(us._is_tmp_name(n), n)


if __name__ == "__main__":
    unittest.main()
