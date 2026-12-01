import importlib.util, json, os, sys, tempfile, unittest
from pathlib import Path
from unittest import mock

PRE = Path(__file__).resolve().parent.parent / "preprocess"
sys.path.insert(0, str(PRE))


def _load(name, file):
    spec = importlib.util.spec_from_file_location(name, PRE / file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class R20(unittest.TestCase):
    def test_swap_images_rolls_back(self):
        imp = _load("imp2d_r20", "2d_importer.py")
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            names = ("image.webp", "preview.webp", "thumbnail.webp")
            for n in names:
                (d / n).write_text("old")
                (d / imp._tmp_name(n, 1)).write_text("new")
            (d / "metadata.json").write_text("{}")
            real = os.replace
            calls = {"n": 0}

            def flaky(a, b):
                if Path(b).name == "preview.webp" and Path(a).name.startswith(".preview.webp.tmp-1") \
                        and not str(a).endswith("-old"):
                    raise PermissionError("held")
                return real(a, b)
            with mock.patch.object(imp.os, "replace", flaky):
                with self.assertRaises(PermissionError):
                    imp._swap_images(d, names, 1, d / "metadata.json", "{}")
            for n in names:
                self.assertEqual((d / n).read_text(), "old")
            self.assertEqual((d / "metadata.json").read_text(), "{}")

    def test_swap_images_ok(self):
        imp = _load("imp2d_r20b", "2d_importer.py")
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            names = ("image.webp", "preview.webp", "thumbnail.webp")
            (d / "image.webp").write_text("old")
            for n in names:
                (d / imp._tmp_name(n, 1)).write_text("new")
            imp._swap_images(d, names, 1, d / "metadata.json", '{"a":1}')
            for n in names:
                self.assertEqual((d / n).read_text(), "new")
            self.assertEqual(sorted(p.name for p in d.iterdir()),
                             sorted(list(names) + ["metadata.json"]))

    def test_write_container_no_truncated_file(self):
        ts = _load("ts_r20", "tracking_sources.py")
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "out.json.gz"
            with self.assertRaises(ValueError):
                ts.write_container({"x": float("nan")}, p)
            self.assertEqual(list(Path(d).iterdir()), [])
            ts.write_container({"x": 1}, p)
            self.assertTrue(p.is_file())

    def test_corrupt_marker_names_file(self):
        rp = _load("rp_r20", "run_preprocess.py")
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / rp.SWAP_MARKER).write_text("{not json")
            with self.assertRaises(ValueError) as cm:
                rp.recover_interrupted_publish(d)
            self.assertIn(rp.SWAP_MARKER, str(cm.exception))


if __name__ == "__main__":
    unittest.main()
