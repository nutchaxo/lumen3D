"""Trash: copies in flight survive, '.purge-' grace, id regex, safe rebuilt folder."""
import json
import os
import shutil
import sys
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import dataset_trash as trash  # noqa: E402


class R08(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.web = self.tmp / "DATA_WEB"
        self.up = self.tmp / "uploads"

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _entry_with_part(self):
        e = self.up / "trash" / "3d__x__20200101T000000Z-abcdef"
        (e / ".part-data-x").mkdir(parents=True)
        (e / "entry.json").write_text("{}", encoding="utf-8")
        (e / ".part-data-x" / "pack.bin").write_bytes(b"1")
        return e

    def test_fresh_inner_file_keeps_entry_and_old_reclaims(self):
        e = self._entry_with_part()
        old = trash._now().timestamp() - 5 * 86400
        os.utime(e, (old, old))
        os.utime(e / "entry.json", (old, old))
        os.utime(e / ".part-data-x", (old, old))      # inner file stays fresh
        self.assertEqual(trash.purge_expired(self.up, trash._now() + timedelta(hours=3)), [])
        self.assertTrue(e.exists())
        os.utime(e / ".part-data-x" / "pack.bin", (old, old))
        self.assertEqual(trash.purge_expired(self.up, trash._now() + timedelta(hours=3)), [e.name])

    def test_in_process_move_is_never_reclaimed(self):
        e = self._entry_with_part()
        old = trash._now().timestamp() - 5 * 86400
        for p in (e, e / "entry.json", e / ".part-data-x", e / ".part-data-x" / "pack.bin"):
            os.utime(p, (old, old))
        trash._MOVING.add(str(e))
        try:
            self.assertEqual(trash.purge_expired(self.up), [])
        finally:
            trash._MOVING.discard(str(e))
        self.assertEqual(trash.purge_expired(self.up), [e.name])

    def test_sweep_part_and_purge(self):
        base = self.web / "3d"
        base.mkdir(parents=True)
        part = base / ".part-a-1"
        (part / "d").mkdir(parents=True)
        (part / "d" / "f").write_bytes(b"1")
        purge = base / ".purge-b-1"
        purge.mkdir()
        (purge / "f").write_bytes(b"1")
        old = trash._now().timestamp() - 7200
        os.utime(part, (old, old))
        os.utime(purge, (old, old))
        trash._sweep_leftovers(base)
        self.assertTrue(part.exists())                # inner file fresh
        self.assertFalse(purge.exists())              # past the 120 s grace
        young = base / ".purge-c-1"
        young.mkdir()
        trash._sweep_leftovers(base)
        self.assertTrue(young.exists())

    def test_trash_id_trailing_newline_refused(self):
        self.assertIsNone(trash._entry_dir(self.up, "3d__x__20200101T000000Z-abc\n"))
        self.assertIsNotNone(trash._entry_dir(self.up, "3d__x__20200101T000000Z-abc"))

    def test_rebuild_rejects_dotdot_folder(self):
        e = self.up / "trash" / "3d__..__20200101T000000Z-abcdef"
        (e / "data").mkdir(parents=True)
        self.assertIsNone(trash._rebuild_entry(e))

    def test_restore_revalidates_entry_folder(self):
        e = self.up / "trash" / "3d__x__20200101T000000Z-abcdef"
        (e / "data").mkdir(parents=True)
        (e / "entry.json").write_text(json.dumps(
            {"trashId": e.name, "type": "3d", "folder": ".."}), encoding="utf-8")
        status, body = trash.restore(self.web, self.up, e.name)
        self.assertEqual((status, body["error"]), (500, "corrupt_entry"))


if __name__ == "__main__":
    unittest.main()
