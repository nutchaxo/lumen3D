"""m005 plane-pack header checks, stage-A tile format, m004 paused assembly, status counts."""
import shutil
import struct
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

try:
    import numpy  # noqa: F401
    import dataset_migrations as dm
    import test_mig_php_parity as base
    from test_v3_py_migrations import make_3d
    from test_format5_browser_protocol import client_unit
except Exception as exc:  # pragma: no cover
    print(f"SKIP: numpy/Pillow/dataset_migrations unavailable ({exc})")
    sys.exit(0)

M5 = "m005-matrix"
DS = "3d/SYN3"


class F06(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="lumen-f06-"))
        src = base.Tree(cls.tmp / "src")
        for t in ("3d", "2d", "live"):
            (src.data_web / t).mkdir(parents=True)
        src.py()
        make_3d(src.data_web, X=300, Y=200, Z=40, C=2, voxel=(0.5, 0.5, 1.6))
        for mid in ("m002-planes", "m003-layer-mips"):
            dm.plan_job(DS, mid)
            while dm.unit_run(DS, mid, 20)["done"] < dm.plan_job(DS, mid)["total"]:
                pass
            while not dm.finalize(DS, mid).get("complete"):
                pass
        dm.plan_job(DS, "m004-bricks-v3")
        while dm.unit_run(DS, "m004-bricks-v3", 20)["done"] < dm.plan_job(DS, "m004-bricks-v3")["total"]:
            pass
        cls.src = src

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)
        dm.configure(ROOT)

    def test_plane_pack_header_refused(self):
        dst = self.tmp / "planes"
        shutil.copytree(self.src.base, dst)
        base.Tree(dst).py()
        while not dm.finalize(DS, "m004-bricks-v3").get("complete"):
            pass
        plan = dm._plan_for(DS)
        us = dm._unitset(plan, M5)
        levels = us.levels
        pack = plan.ds_dir / "planes" / dm.pack_name(0)
        good = pack.read_bytes()
        try:
            pack.write_bytes(good[:10])
            with self.assertRaises(dm.MigrationError) as cm:
                dm._m005_plane_tiles(plan, Path(self.tmp), 0, 0, 0, 0, 0, 100, 0, 100, levels)
            self.assertEqual(cm.exception.code, "plane_unreadable")
            wrong = bytearray(good)
            struct.pack_into("<H", wrong, 6, 5)   # another channel count
            pack.write_bytes(bytes(wrong))
            with self.assertRaises(dm.MigrationError) as cm:
                dm._m005_plane_tiles(plan, Path(self.tmp), 0, 0, 0, 0, 0, 100, 0, 100, levels)
            self.assertEqual(cm.exception.code, "plane_unreadable")
        finally:
            pack.write_bytes(good)

    def test_stage_a_tile_format(self):
        dst = self.tmp / "stagea"
        shutil.copytree(self.src.base, dst)
        base.Tree(dst).py()
        while not dm.finalize(DS, "m004-bricks-v3").get("complete"):
            pass
        plan = dm.plan_job(DS, M5)
        key = next(k for k in plan["units"] if k.startswith("A."))
        body = client_unit(DS, key)
        unit = dm._m005_parse(key)
        us = dm._unitset(dm._plan_for(DS), M5)
        self.assertTrue(dm._m005_validate_put(us, unit, body))
        # Same size, 16-bit greyscale: the IHDR bit depth is byte 24 of the PNG.
        bad = bytearray(body)
        i = bad.find(b"IHDR")
        self.assertGreater(i, 0)
        bad[i + 4 + 8] = 16
        with self.assertRaises(dm.MigrationError) as cm:
            dm._m005_validate_put(us, unit, bytes(bad))
        self.assertEqual(cm.exception.code, "bad_blob")

    def test_paused_assembly_identical(self):
        trees = {}
        for name, secs in (("whole", None), ("paused", 1e-9)):
            dst = self.tmp / name
            shutil.copytree(self.src.base, dst)
            t = base.Tree(dst)
            t.py()
            pauses = 0
            while True:
                out = dm.finalize(DS, "m004-bricks-v3", secs, keep_previous=False)
                if out.get("complete"):
                    break
                pauses += 1
                self.assertLess(pauses, 10000)
            trees[name] = (dst, pauses)
        self.assertGreater(trees["paused"][1], 1)
        def files(root):
            b = next(root.rglob("bricks")) if not (root / "bricks").is_dir() else root / "bricks"
            return {f.relative_to(b).as_posix(): f.read_bytes() for f in b.rglob("*") if f.is_file()
                    and f.name != "manifest.json"}
        a, b = files(trees["whole"][0]), files(trees["paused"][0])
        self.assertTrue(a)
        self.assertEqual(a, b)

    def test_remaining_matches_brute_force(self):
        dst = self.tmp / "remain"
        shutil.copytree(self.src.base, dst)
        base.Tree(dst).py()
        while not dm.finalize(DS, "m004-bricks-v3").get("complete"):
            pass
        dm.plan_job(DS, M5)
        plan = dm._plan_for(DS)
        us = dm._unitset(plan, M5)
        keys = [dm.unit_key_for(M5, u) for u in us.units]
        done = keys[::3] + ["nope.1.2"]
        rest = [u for u in us.units if dm.unit_key_for(M5, u) not in set(done)]
        self.assertEqual(dm._remaining(us, done), (len(rest), sum(us.unit_bytes[u] for u in rest)))
        self.assertEqual(dm._remaining(us, []), (len(us.units), sum(us.unit_bytes.values())))


if __name__ == "__main__":
    unittest.main()
