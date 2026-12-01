"""2D importer robustness (modes, exposure, atomic re-import, own download) and the
timelapse global window's pooled subsample.

Run: python -m unittest tests.test_audit_f60_preprocess
"""
import importlib.util
import shutil
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
PRE = ROOT / "preprocess"
sys.path.insert(0, str(PRE))

try:
    import numpy as np
    from PIL import Image
except ImportError as exc:  # pragma: no cover
    print(f"SKIP numpy / Pillow missing: {exc}")
    raise unittest.SkipTest(str(exc))


def _load(name, filename):
    spec = importlib.util.spec_from_file_location(name, str(PRE / filename))
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


importer = _load("lumen_f60_2d_importer", "2d_importer.py")


class Modes(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen_f60_"))

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _rgb_of(self, im):
        path = self.tmp / "m.tif"
        im.save(path)
        with Image.open(path) as opened:
            rgb = importer.compose_rgb(importer.read_planes(opened, ""), [])
            expected = np.array(opened.convert("RGB"))
        return rgb, expected

    def test_modes_give_rgb_uint8(self):
        base = np.random.RandomState(1).randint(0, 255, (6, 5, 4), dtype=np.uint8)
        images = [Image.fromarray(base[:, :, :2], "LA"), Image.fromarray(base, "CMYK"),
                  Image.fromarray(base, "RGBA"),
                  Image.fromarray(base[:, :, 0], "L").convert("P")]
        for im in images:
            with self.subTest(mode=im.mode):
                rgb, expected = self._rgb_of(im)
                self.assertEqual(rgb.shape, (6, 5, 3))
                self.assertEqual(rgb.dtype, np.uint8)
                if im.mode in ("CMYK", "P"):
                    self.assertTrue(np.array_equal(rgb, expected))

    def test_multi_page_palette_keeps_indexes_for_luts(self):
        base = np.random.RandomState(2).randint(1, 255, (4, 5), dtype=np.uint8)
        pages = [Image.fromarray(base, "L").convert("P") for _ in range(3)]
        path = self.tmp / "p.tif"
        pages[0].save(path, save_all=True, append_images=pages[1:])
        luts = [bytes(i if k == c else 0 for k in range(3) for i in range(256)) for c in range(3)]
        with Image.open(path) as opened:
            planes = importer.read_planes(opened, "channels=3")
        self.assertEqual(len(planes), 3)
        self.assertEqual(planes[0].ndim, 2)
        rgb = importer.compose_rgb(planes, luts)
        for c in range(3):
            self.assertTrue(rgb[:, :, c].any())

    def test_two_channel_array_is_replicated(self):
        rgb = importer.compose_rgb([np.full((2, 2, 2), 7, np.uint8)], [])
        self.assertEqual(rgb.shape, (2, 2, 3))


class Exposure(unittest.TestCase):
    def test_non_numeric_exposure_dropped(self):
        info = "S Image|ExposureTime = 1/60\nS Image|Zoom = 2"
        out = importer.leica_fields(info, "S")
        self.assertNotIn("exposureMs", out)
        self.assertEqual(out["zoom"], 2.0)

    def test_numeric_exposure(self):
        out = importer.leica_fields("S Image|ExposureTime = 0.05", "S")
        self.assertEqual(out["exposureMs"], 50.0)


class Reimport(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen_f60_"))
        self.src = self.tmp / "in"
        self.src.mkdir()
        self.tif = self.src / "Dll4.lif - E8.5 x2 240312 1.tif"
        Image.fromarray(np.random.RandomState(2).randint(0, 255, (40, 50, 3), dtype=np.uint8)).save(self.tif)
        self.out = self.tmp / "out"
        self.args = types.SimpleNamespace(line=None, staining="", force=True, with_downloads=True,
                                          lossless=False)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_failure_leaves_previous_dataset(self):
        ds = importer.import_tiff(self.tif, self.out, self.args)
        before = {n: (ds / n).read_bytes() for n in ("image.webp", "metadata.json")}
        with mock.patch.object(importer, "build_metadata", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                importer.import_tiff(self.tif, self.out, self.args)
        for n, data in before.items():
            self.assertEqual((ds / n).read_bytes(), data)
        self.assertEqual([p.name for p in ds.iterdir() if ".tmp-" in p.name], [])

    def test_reimport_from_own_download(self):
        ds = importer.import_tiff(self.tif, self.out, self.args)
        own = ds / "download" / self.tif.name
        data = own.read_bytes()
        importer.import_tiff(own, self.out, self.args)
        self.assertEqual(own.read_bytes(), data)


class GlobalBounds(unittest.TestCase):
    def test_bounds_match_concatenation(self):
        try:
            import h5py  # noqa: F401
        except ImportError:
            self.skipTest("h5py missing")
        mod = _load("lumen_f60_image_processor", "2-image_processor.py")
        rs = np.random.RandomState(3)
        frames = [rs.gamma(2.0, 20.0, 4000).astype(np.float32) for _ in range(3)]
        corners = [rs.gamma(2.0, 5.0, 8).astype(np.float32) for _ in range(3)]
        it = iter(zip(frames, corners))
        res0 = {f"t{i}": {"Channel 0": {"Data": types.SimpleNamespace(name=f"d{i}")}} for i in range(3)}
        with mock.patch.object(mod, "sample_channel", side_effect=lambda *a: next(it)), \
                mock.patch.object(mod, "subsample_size", return_value=4000):
            floor, sig, basis = mod._estimate_global_bounds(None, "p", res0, list(res0), 0, (1, 1, 1))
        pooled = np.concatenate(frames)
        f = float(np.percentile(np.concatenate(corners), 99.0))
        above = pooled[pooled > f]
        self.assertEqual(floor, f)
        self.assertEqual(sig, float(np.percentile(above, 99.9)))


if __name__ == "__main__":
    unittest.main()
