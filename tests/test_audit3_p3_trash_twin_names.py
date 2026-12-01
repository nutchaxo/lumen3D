"""The Python trash sweep reclaims the leftovers of the PHP twin ('.<name>.restoring-*',
'.trashing-*') with the same in-flight rule as '.part-*'."""
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import dataset_trash as trash  # noqa: E402


class TwinNames(unittest.TestCase):
    def setUp(self):
        self.base = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.base, ignore_errors=True)

    def make(self, name, age_s):
        d = self.base / name
        d.mkdir()
        f = d / "pack.bin"
        f.write_bytes(b"1")
        t = trash._now().timestamp() - age_s
        for p in (f, d):
            os.utime(p, (t, t))
        return d

    def test_old_leftovers_are_reclaimed_fresh_ones_kept(self):
        names = [".Sample.restoring-0a1b2c3d", ".trashing-0a1b2c3d", ".part-x-0a1b2c3d"]
        old = [self.make(n, 3 * 86400) for n in names]
        fresh = [self.make(n.replace("0a1b", "ffff"), 60) for n in names]
        keep = self.make("Sample", 3 * 86400)
        trash._sweep_leftovers(self.base)
        for d in old:
            self.assertFalse(d.exists(), d.name)
        for d in fresh + [keep]:
            self.assertTrue(d.exists(), d.name)

    def test_in_process_copy_is_kept(self):
        d = self.make(".Sample.restoring-0a1b2c3d", 3 * 86400)
        trash._MOVING.add(str(d))
        try:
            trash._sweep_leftovers(self.base)
            self.assertTrue(d.exists())
        finally:
            trash._MOVING.discard(str(d))


if __name__ == "__main__":
    unittest.main()
