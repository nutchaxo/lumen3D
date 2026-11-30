"""Import staging regressions: double publish, shrunk re-drops, same-size invalid
re-drops, publish leftovers and the metadata lock.

Run: py tests/test_audit_f29_upload.py
"""
import json
import os
import sys
import threading
import unittest
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import upload_staging as us  # noqa: E402
from test_upload_staging import StagingCase, META, sha  # noqa: E402

PACK = "bricks/lod0/c0/pack_00.bin"


class TestDoublePublish(StagingCase):
    def test_second_publish_of_the_same_key_leaves_the_dataset_alone(self):
        self.stage_complete()
        self.assertEqual(us.publish_dataset("3d", "DS")[0], 200)
        dest = self.tmp / "DATA_WEB/3d/DS"
        before = sorted(str(p.relative_to(dest)) for p in dest.rglob("*"))
        st, pl = us.publish_dataset("3d", "DS", overwrite=True)
        self.assertEqual(st, 409, pl)
        self.assertEqual(pl["error"], "not_staged")
        after = sorted(str(p.relative_to(dest)) for p in dest.rglob("*"))
        self.assertEqual(before, after)
        self.assertGreater(len(after), 1)

    def test_a_publish_that_waited_for_the_lock_is_refused(self):
        self.stage_complete()
        results = []
        lock = us._journal_lock(us.dataset_key("3d", "DS"))
        lock.acquire()
        threads = [threading.Thread(target=lambda: results.append(
            us.publish_dataset("3d", "DS", overwrite=True))) for _ in range(2)]
        for t in threads:
            t.start()
        lock.release()
        for t in threads:
            t.join(30)
        codes = sorted(r[0] for r in results)
        self.assertEqual(codes, [200, 409], results)
        dest = self.tmp / "DATA_WEB/3d/DS"
        self.assertTrue((dest / PACK).is_file())


class TestShrunkRedrop(StagingCase):
    def _plan(self, size):
        pl = us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(json.dumps(META))},
            {"path": PACK, "size": size}]}])
        return pl

    def test_a_smaller_file_finalizes_after_a_redrop(self):
        self._plan(300)
        self.send("DS", "metadata.json", json.dumps(META).encode())
        self.send("DS", PACK, b"A" * 300)
        self._plan(200)
        self.send("DS", PACK, b"B" * 200)
        staged = us.staged_file_path("3d", "DS", PACK)
        self.assertEqual(staged.stat().st_size, 200)

    def test_finalize_cuts_a_stale_tail(self):
        self._plan(200)
        self.send("DS", "metadata.json", json.dumps(META).encode())
        staged = us.staged_file_path("3d", "DS", PACK)
        st, pl = us.write_chunk("3d", "DS", PACK, 0, b"B" * 200, sha(b"B" * 200))
        self.assertEqual(st, 200, pl)
        with open(staged, "ab") as fh:
            fh.write(b"tail")
        st, pl = us.finalize_file("3d", "DS", PACK, None)
        self.assertEqual(st, 200, pl)
        self.assertEqual(staged.stat().st_size, 200)


class TestInvalidRedrop(StagingCase):
    def test_a_same_size_corrected_file_is_asked_again(self):
        bad = json.dumps({**META, "type": "xx"}).encode()
        good = json.dumps(META).encode()
        self.assertEqual(len(bad), len(good))
        entry = [{"type": "3d", "folder": "DS", "files": [{"path": "metadata.json", "size": len(bad)}]}]
        us.plan(entry)
        st, pl = us.write_chunk("3d", "DS", "metadata.json", 0, bad, sha(bad))
        self.assertEqual(st, 200, pl)
        first = us.load_journal("3d", "DS")["files"]["metadata.json"]["id"]
        st, pl = us.finalize_file("3d", "DS", "metadata.json", None)
        self.assertEqual(st, 422, pl)
        p = us.plan(entry)
        item = p["datasets"][0]["files"][0]
        self.assertEqual(item["missing"], [0])
        self.assertNotEqual(item["fileId"], first)
        self.send("DS", "metadata.json", good)


class TestPublishLeftovers(StagingCase):
    def _base(self):
        base = self.tmp / "DATA_WEB/3d"
        base.mkdir(parents=True)
        return base

    def test_marked_husk_is_deleted_not_restored(self):
        base = self._base()
        husk = base / ".replaced-X-100"
        husk.mkdir()
        (husk / us._DISCARD_MARKER).touch()
        us.recover_publish_leftovers()
        self.assertFalse(husk.exists())
        self.assertFalse((base / "X").exists())

    def test_discard_folder_is_always_deleted(self):
        base = self._base()
        (base / ".discard-X-100").mkdir()
        us.recover_publish_leftovers()
        self.assertFalse((base / ".discard-X-100").exists())

    def test_unmarked_replaced_folder_is_still_restored(self):
        base = self._base()
        (base / ".replaced-X-100").mkdir()
        us.recover_publish_leftovers()
        self.assertTrue((base / "X").is_dir())

    def test_overwrite_publish_leaves_no_dot_folder(self):
        self.stage_complete()
        us.publish_dataset("3d", "DS")
        self.stage_complete()
        self.assertEqual(us.publish_dataset("3d", "DS", overwrite=True)[0], 200)
        left = [p.name for p in (self.tmp / "DATA_WEB/3d").iterdir() if p.name.startswith(".")]
        self.assertEqual(left, [])


class TestMetaLock(StagingCase):
    def test_publish_holds_the_metadata_lock_during_the_swap(self):
        meta_lock = threading.RLock()
        us.configure(self.tmp, meta_lock=meta_lock)
        self.stage_complete()
        self.assertEqual(us.publish_dataset("3d", "DS")[0], 200)
        self.stage_complete()
        seen = []
        real = us._replace_retry

        def spy(a, b, *args, **kw):
            seen.append(meta_lock._is_owned())
            return real(a, b, *args, **kw)

        us._replace_retry = spy
        try:
            self.assertEqual(us.publish_dataset("3d", "DS", overwrite=True)[0], 200)
        finally:
            us._replace_retry = real
        self.assertTrue(seen and all(seen), seen)


if __name__ == "__main__":
    unittest.main(verbosity=2)
