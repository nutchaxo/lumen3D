"""A v5/v6 manifest whose level voxelSize is not a positive finite number is refused (format5.bricks_problem)."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    import numpy  # noqa: F401
    import format5
except ImportError:
    format5 = None


@unittest.skipIf(format5 is None, "SKIP numpy missing")
class VoxelSizeRefused(unittest.TestCase):
    def problem(self, voxel):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "bricks").mkdir()
            level = {"level": 0, "gridSize": {"x": 1, "y": 1, "z": 1}}
            if voxel is not None:
                level["voxelSize"] = voxel
            (Path(d) / "bricks" / "manifest.json").write_text(
                json.dumps({"schema": "iribhm-bricks-v5", "levels": [level]}), encoding="utf-8")
            return format5.bricks_problem(d, 5)

    def test_bad_voxel_sizes(self):
        for bad in ({"x": 0, "y": 1, "z": 1}, {"x": "1", "y": 1, "z": 1}, {"x": 1, "y": -1, "z": 1}, {"x": 1, "y": 1}, [1, 1, 1]):
            self.assertIn("voxelSize", self.problem(bad) or "", bad)

    def test_good_or_absent_voxel_size_passes_this_check(self):
        for ok in (None, {"x": 0.5, "y": 0.5, "z": 1.6}):
            self.assertNotIn("voxelSize", self.problem(ok) or "")


@unittest.skipIf(format5 is None, "SKIP numpy missing")
class UploadValidatorVoxelSize(unittest.TestCase):
    """upload_staging._validate_manifest_v5 applies the same voxelSize rule as the PHP twin."""

    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(ROOT / "tests"))
        try:
            import dataset_migrations as dm
            import upload_staging
            from test_v3_py_migrations import make_3d
        except Exception as exc:  # pragma: no cover
            raise unittest.SkipTest(f"SKIP: fixtures unavailable ({exc})")
        cls.us = upload_staging
        cls.src = Path(tempfile.mkdtemp(prefix="lumen-h20-"))
        for t in ("3d", "2d", "live"):
            (cls.src / "DATA_WEB" / t).mkdir(parents=True)
        dm.configure(cls.src)
        make_3d(cls.src / "DATA_WEB", X=300, Y=140, Z=20, C=1, voxel=(0.5, 0.5, 1.6))
        ds = "3d/SYN3"
        for mid in ("m002-planes", "m003-layer-mips", "m004-bricks-v3", "m005-matrix"):
            dm.plan_job(ds, mid)
            while dm.unit_run(ds, mid, 20)["done"] < dm.plan_job(ds, mid)["total"]:
                pass
            while not dm.finalize(ds, mid).get("complete"):
                pass
        dm.configure(ROOT)
        cls.man = json.loads((cls.src / "DATA_WEB/3d/SYN3/bricks/manifest.json").read_text(encoding="utf-8"))

    @classmethod
    def tearDownClass(cls):
        import shutil
        shutil.rmtree(cls.src, ignore_errors=True)

    def check(self, voxel, present=True):
        man = json.loads(json.dumps(self.man))
        if present:
            man["levels"][0]["voxelSize"] = voxel
        else:
            man["levels"][0].pop("voxelSize", None)
        return self.us._validate_manifest_v5(man, 5)

    def test_refused(self):
        bad = [{"x": 0, "y": 1, "z": 1}, {"x": 1, "y": -1, "z": 1}, {"x": "1", "y": 1, "z": 1},
               {"x": float("nan"), "y": 1, "z": 1}, {"x": float("inf"), "y": 1, "z": 1},
               {"x": True, "y": 1, "z": 1}, {"x": 1, "y": 1}, [1, 1, 1], 5, "x"]
        for v in bad:
            self.assertEqual(self.check(v), (False, "manifest_level_0_bad_voxelSize"), v)

    def test_accepted(self):
        self.assertEqual(self.check(None, present=False), (True, None))
        self.assertEqual(self.check(None), (True, None))
        self.assertEqual(self.check({"x": 0.5, "y": 0.5, "z": 1.6}), (True, None))


if __name__ == "__main__":
    unittest.main()
