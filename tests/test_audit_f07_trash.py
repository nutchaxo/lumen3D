"""Trash moves across volumes never leave both copies incomplete."""
import errno
import json
import os
import shutil
import sys
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import dataset_trash as trash  # noqa: E402

_real_rename = os.rename


def _exdev_for(paths):
    """os.rename that refuses (EXDEV) a rename whose source is one of `paths`."""
    seen = set()

    def fake(a, b, *args, **kw):
        if Path(a) in paths and Path(a) not in seen:
            seen.add(Path(a))
            raise OSError(errno.EXDEV, "cross-device")
        return _real_rename(a, b, *args, **kw)
    return fake


class CrossVolume(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.web = self.tmp / "DATA_WEB"
        self.up = self.tmp / "uploads"

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def make(self, folder="demo"):
        d = self.web / "3d" / folder
        (d / "bricks").mkdir(parents=True)
        (d / "bricks" / "p.bin").write_bytes(b"x" * 10)
        (d / "metadata.json").write_text(json.dumps({"name": "D", "type": "3d", "id": f"3d/{folder}"}), encoding="utf-8")
        return d

    def test_source_cannot_be_hidden_keeps_both_complete(self):
        d = self.make()
        # the cross-volume rename of src fails, and so does the tombstone rename
        def fake(a, b, *args, **kw):
            if Path(a) == d:
                raise OSError(errno.EXDEV if Path(b).parent.name != "3d" else errno.EACCES, "x")
            return _real_rename(a, b, *args, **kw)
        with mock.patch("os.rename", fake):
            st, _ = trash.move_to_trash(self.web, self.up, "3d/demo")
        self.assertEqual(st, 409)
        self.assertTrue((d / "bricks" / "p.bin").exists())
        self.assertEqual(list((self.up / "trash").iterdir()), [])

    def test_exdev_delete_hides_source_and_keeps_trash(self):
        d = self.make()
        with mock.patch("os.rename", _exdev_for({d})):
            st, pl = trash.move_to_trash(self.web, self.up, "3d/demo")
        self.assertEqual(st, 200)
        self.assertFalse(d.exists())
        data = self.up / "trash" / pl["trashId"] / "data"
        self.assertTrue((data / "bricks" / "p.bin").exists())

    def test_copy_failure_leaves_source(self):
        d = self.make()
        with mock.patch("os.rename", _exdev_for({d})), \
                mock.patch("shutil.copy2", side_effect=OSError(errno.ENOSPC, "full")):
            st, body = trash.move_to_trash(self.web, self.up, "3d/demo")
        self.assertEqual(st, 507)
        self.assertEqual(body["error"], "insufficient_disk")
        self.assertTrue((d / "metadata.json").exists())

    def test_restore_copy_failure_leaves_no_partial_target(self):
        self.make()
        _, pl = trash.move_to_trash(self.web, self.up, "3d/demo")
        data = self.up / "trash" / pl["trashId"] / "data"
        def bad_copy(src, dst, **kw):
            os.makedirs(dst)
            raise OSError(errno.ENOSPC, "full")
        with mock.patch("os.rename", _exdev_for({data})), mock.patch("shutil.copytree", bad_copy):
            st, body = trash.restore(self.web, self.up, pl["trashId"])
        self.assertEqual(st, 507)
        self.assertEqual(body["error"], "insufficient_disk")
        self.assertFalse((self.web / "3d" / "demo").exists())
        self.assertEqual([p.name for p in (self.web / "3d").iterdir()], [])
        self.assertTrue(data.is_dir())
        self.assertEqual(trash.restore(self.web, self.up, pl["trashId"])[0], 200)

    def test_exdev_restore_works(self):
        self.make()
        _, pl = trash.move_to_trash(self.web, self.up, "3d/demo")
        data = self.up / "trash" / pl["trashId"] / "data"
        with mock.patch("os.rename", _exdev_for({data})):
            st, _ = trash.restore(self.web, self.up, pl["trashId"])
        self.assertEqual(st, 200)
        self.assertTrue((self.web / "3d" / "demo" / "bricks" / "p.bin").exists())

    def test_unreadable_entry_keeps_data_and_is_rebuilt(self):
        self.make()
        _, pl = trash.move_to_trash(self.web, self.up, "3d/demo")
        edir = self.up / "trash" / pl["trashId"]
        (edir / "entry.json").write_text("{not json", encoding="utf-8")
        later = trash._now() + timedelta(hours=2)
        self.assertEqual(trash.purge_expired(self.up, later), [])
        self.assertTrue((edir / "data").is_dir())
        entry = json.loads((edir / "entry.json").read_text(encoding="utf-8"))
        self.assertEqual(entry["id"], "3d/demo")
        self.assertEqual(entry["trashId"], pl["trashId"])
        self.assertEqual(len(trash.list_entries(self.up)["entries"]), 1)

    def test_partial_purge_is_not_listed_again(self):
        self.make()
        _, pl = trash.move_to_trash(self.web, self.up, "3d/demo")
        edir = self.up / "trash" / pl["trashId"]
        # the final erase stops on a locked file: the tomb keeps part of the data
        with mock.patch.object(trash, "_rmtree", lambda p: None):
            self.assertEqual(trash.purge(self.up, pl["trashId"])[0], 200)
        self.assertFalse(edir.exists())
        later = trash._now() + timedelta(hours=2)
        self.assertEqual(trash.list_entries(self.up, later)["entries"], [])
        self.assertEqual([p.name for p in (self.up / "trash").iterdir()], [])

    def test_sweep_reclaims_stale_part_copies(self):
        self.make()
        part = self.web / "3d" / ".part-demo-abcd1234"
        part.mkdir()
        (part / "x.bin").write_bytes(b"1")
        later = trash._now() + timedelta(hours=30)
        os.utime(part, (later.timestamp() - 108000, later.timestamp() - 108000))
        trash.purge_expired(self.up, later, self.web)
        self.assertFalse(part.exists())
        self.assertTrue((self.web / "3d" / "demo").is_dir())

    def test_disk_full_on_one_file_answers_507(self):
        self.make()
        def full(src, dst, *a, **kw):
            raise OSError(errno.ENOSPC, "full")
        d = self.web / "3d" / "demo"
        with mock.patch("os.rename", _exdev_for({d})), mock.patch("shutil.copy2", full):
            st, body = trash.move_to_trash(self.web, self.up, "3d/demo")
        self.assertEqual((st, body["error"]), (507, "insufficient_disk"))
        self.assertTrue((d / "bricks" / "p.bin").exists())

    def test_long_folder_name_round_trip(self):
        folder = "E" + "a" * 179
        self.make(folder)
        st, pl = trash.move_to_trash(self.web, self.up, f"3d/{folder}")
        self.assertEqual(st, 200)
        self.assertLessEqual(len(pl["trashId"]), 200)
        rows = trash.list_entries(self.up)["entries"]
        self.assertEqual(rows[0]["folder"], folder)
        self.assertEqual(trash.restore(self.web, self.up, pl["trashId"])[0], 200)
        self.assertTrue((self.web / "3d" / folder).is_dir())
        _, pl2 = trash.move_to_trash(self.web, self.up, f"3d/{folder}")
        self.assertEqual(trash.purge(self.up, pl2["trashId"])[0], 200)
        # an id made by an older build, longer than 200, is still reachable
        old = self.up / "trash" / ("3d__" + folder + "__20200101T000000Z-abcdef")
        (old / "data").mkdir(parents=True)
        self.assertEqual(trash.purge(self.up, old.name)[0], 200)


if __name__ == "__main__":
    unittest.main()
