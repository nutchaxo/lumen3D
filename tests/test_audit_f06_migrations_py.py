"""Regression tests for small hardening fixes in dataset_migrations.py."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import dataset_migrations as dm  # noqa: E402


class SafeRelFile(unittest.TestCase):
    def test_rejects_unsafe(self):
        base = Path(tempfile.gettempdir()) / "bricks"
        for u in ("x/C:foo", "a/b:s", "a/.x", "../x", "a//b", ""):
            with self.assertRaises(ValueError, msg=u):
                dm._safe_rel_file(base, u)

    def test_accepts_pack(self):
        base = Path(tempfile.gettempdir()) / "bricks"
        self.assertEqual(dm._safe_rel_file(base, "lod0/pack_000.bin"), base / "lod0" / "pack_000.bin")


class FormatVersion(unittest.TestCase):
    def test_infinity(self):
        self.assertEqual(dm.format_version({"formatVersion": float("inf")}), 1)
        self.assertEqual(dm.format_version(json.loads('{"formatVersion": 1e999}')), 1)
        self.assertEqual(dm.format_version({"formatVersion": 4}), 4)


class RequireJob(unittest.TestCase):
    def test_late_writer_refused(self):
        with tempfile.TemporaryDirectory() as d:
            store = Path(d) / "3d__x__m004-bricks-v3"
            with self.assertRaises(dm.MigrationError):
                dm._require_job(store)
            (Path(d) / (store.name + ".json")).write_text("{}")
            dm._require_job(store)


if __name__ == "__main__":
    unittest.main()
