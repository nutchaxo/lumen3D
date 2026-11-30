"""Import staging: stale chunk after a discard, thumbnail lock, control characters in
paths, concurrent metadata saves, huge v5 manifest dimensions.

Run: py tests/test_audit_f29_upload_races.py
"""
import json
import os
import sys
import threading
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import upload_staging as us  # noqa: E402
from test_upload_staging import StagingCase, META, sha  # noqa: E402

PACK = "bricks/lod0/c0/pack_00.bin"


class TestPaths(unittest.TestCase):
    def test_trailing_newline_is_refused(self):
        self.assertIsNone(us.classify_path("live", "bricks/t001/manifest.json\n"))
        self.assertIsNone(us.classify_path("live", "bricks/t001/lod0/c0/pack_000001.bin\n"))

    def test_control_characters_are_refused(self):
        self.assertIsNone(us._safe_rel("a\tb"))
        self.assertIsNone(us._safe_rel("a/b\n"))
        self.assertIsNone(us._safe_rel("a/b\x7f"))
        self.assertEqual(us._safe_rel("a/b.bin"), "a/b.bin")


class TestStaleChunk(StagingCase):
    def test_chunk_after_discard_recreates_nothing(self):
        data = b"A" * 100
        pl = us.plan([{"type": "3d", "folder": "DS", "files": [{"path": PACK, "size": 100}]}])
        fid = pl["datasets"][0]["files"][0]["fileId"] if "datasets" in pl else pl["files"][0]["fileId"]
        self.assertEqual(us.discard_dataset("3d", "DS")[0], 200)
        st, out = us.write_chunk("3d", "DS", PACK, 0, data, sha(data), file_id=fid)
        self.assertEqual(st, 409, out)
        self.assertFalse((self.tmp / "uploads/staging/3d/DS").exists()
                         or us.staging_dataset_dir("3d", "DS").exists())

    def test_chunk_landing_after_the_journal_vanished_leaves_nothing(self):
        data = b"A" * 100
        pl = us.plan([{"type": "3d", "folder": "DS", "files": [{"path": PACK, "size": 100}]}])
        fid = pl["datasets"][0]["files"][0]["fileId"] if "datasets" in pl else pl["files"][0]["fileId"]
        real = us._write_at

        def write_then_discard(dest, offset, buf):
            real(dest, offset, buf)
            self.assertTrue(dest.is_file())
            us.journal_path("3d", "DS").unlink()

        us._write_at = write_then_discard
        try:
            st, out = us.write_chunk("3d", "DS", PACK, 0, data, sha(data), file_id=fid)
        finally:
            us._write_at = real
        self.assertEqual(st, 409, out)
        ds = us.staging_dataset_dir("3d", "DS")
        self.assertFalse(us.staged_file_path("3d", "DS", PACK).exists())
        self.assertFalse(ds.exists(), list(ds.rglob("*")) if ds.exists() else None)


class TestThumbLock(StagingCase):
    def test_replan_keeps_the_operator_thumbnail(self):
        old = b"RIFF" + b"0" * 20
        files = lambda n: [{"type": "3d", "folder": "DS", "files": [
            {"path": "thumbnail.webp", "size": n}]}]
        us.plan(files(len(old)))
        self.send("DS", "thumbnail.webp", old)
        mine = b"RIFF" + b"1" * 50
        self.assertEqual(us.save_staged_thumbnail("3d", "DS", mine)[0], 200)
        pl = us.plan(files(len(old) + 7))
        item = (pl["files"] if "files" in pl else pl["datasets"][0]["files"])[0]
        self.assertEqual(item.get("skip"), "locked")
        st, out = us.write_chunk("3d", "DS", "thumbnail.webp", 0, b"x" * (len(old) + 7),
                                 sha(b"x" * (len(old) + 7)))
        self.assertEqual(out.get("skipped"), "locked")
        self.assertEqual(us.staged_file_path("3d", "DS", "thumbnail.webp").read_bytes(), mine)


class TestMetadataRace(StagingCase):
    def test_disjoint_saves_both_survive(self):
        mb = json.dumps(META).encode()
        us.plan([{"type": "3d", "folder": "DS", "files": [{"path": "metadata.json", "size": len(mb)}]}])
        self.send("DS", "metadata.json", mb)
        res = []
        ts = [threading.Thread(target=lambda k=k: res.append(
            us.write_staged_metadata("3d", "DS", {k: "v" + k}))) for k in ("alpha", "beta", "gamma")]
        for t in ts:
            t.start()
        for t in ts:
            t.join(30)
        self.assertTrue(all(r[0] == 200 for r in res), res)
        saved = json.loads(us.staged_file_path("3d", "DS", "metadata.json").read_text("utf-8"))
        for k in ("alpha", "beta", "gamma"):
            self.assertEqual(saved.get(k), "v" + k)


class TestCrossCheckHuge(unittest.TestCase):
    def test_huge_dimensions_stop_at_first_missing(self):
        import tempfile
        from pathlib import Path
        d = Path(tempfile.mkdtemp(prefix="lumen-x5-"))
        self.addCleanup(__import__("shutil").rmtree, d, True)
        man = {"schema": "iribhm-bricks-v6", "channels": 1,
               "index": {"columns": {"ll": {}, "q30": {}}, "cuts": []},
               "levels": [
                   {"gridSize": {"x": 1, "y": 1, "z": 1}, "dimensions": {"x": 64, "y": 64, "z": 64}},
                   {"gridSize": {"x": 1, "y": 1, "z": 1}, "dimensions": {"x": 64, "y": 64, "z": 2 ** 40}}]}
        (d / "bricks").mkdir()
        t = time.time()
        errs = us._cross_check_v5(d, man)
        self.assertLess(time.time() - t, 20)
        self.assertIn("missing_store:bricks/xy/l1/z00000.bin", errs)
        self.assertLess(len(errs), 20)


if __name__ == "__main__":
    unittest.main()
