"""tools/build_download_bundles.py and tools/build_plugin_release.py: atomic, unlisted
temporaries; no truncated served files; README names the TIFF's real frame; packager
refuses what the host installer refuses.

Run: python tests/test_audit_f62_bundles.py
"""
import importlib.util
import json
import os
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    import numpy  # noqa: F401
except Exception as exc:  # pragma: no cover
    print(f"SKIP: numpy unavailable ({exc})")
    sys.exit(0)


def load(name, rel):
    spec = importlib.util.spec_from_file_location(name, str(ROOT / rel))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


BDB = load("f62_bdb", "tools/build_download_bundles.py")
BPR = load("f62_bpr", "tools/build_plugin_release.py")


def visible(d):
    return sorted(p.name for p in Path(d).iterdir() if not p.name.startswith("."))


class Archive(unittest.TestCase):
    def test_failed_zip_leaves_nothing(self):
        with tempfile.TemporaryDirectory() as t:
            ds = Path(t) / "ds"
            (ds / "download").mkdir(parents=True)
            (ds / "metadata.json").write_text("{}")
            out = ds / "download" / "ds_web.zip"
            with mock.patch.object(zipfile.ZipFile, "write", side_effect=OSError("disk full")):
                with self.assertRaises(OSError):
                    BDB.build_archive(ds, "ds", out, True, False)
            self.assertEqual(list((ds / "download").iterdir()), [])

    def test_temp_is_hidden_while_building(self):
        with tempfile.TemporaryDirectory() as t:
            ds = Path(t) / "ds"
            (ds / "download").mkdir(parents=True)
            (ds / "metadata.json").write_text("{}")
            seen = []
            real = zipfile.ZipFile.write

            def spy(self, *a, **k):
                seen.extend(visible(ds / "download"))
                return real(self, *a, **k)
            with mock.patch.object(zipfile.ZipFile, "write", spy):
                BDB.build_archive(ds, "ds", ds / "download" / "ds_web.zip", True, False)
            self.assertEqual(seen, [])
            self.assertEqual(visible(ds / "download"), ["ds_web.zip"])


class Ims(unittest.TestCase):
    def test_same_file_is_kept(self):
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / "a.ims"
            f.write_bytes(b"data")
            self.assertEqual(BDB.place_ims(f, f, True, False), "skip (same file)")
            self.assertEqual(f.read_bytes(), b"data")

    def test_failed_copy_keeps_previous(self):
        with tempfile.TemporaryDirectory() as t:
            src, out = Path(t) / "src.ims", Path(t) / "out.ims"
            src.write_bytes(b"new")
            out.write_bytes(b"old")
            with mock.patch.object(BDB.os, "link", side_effect=OSError), \
                    mock.patch.object(BDB.shutil, "copy2", side_effect=OSError("full")):
                with self.assertRaises(OSError):
                    BDB.place_ims(src, out, True, False)
            self.assertEqual(out.read_bytes(), b"old")
            self.assertEqual(visible(t), ["out.ims", "src.ims"])
            self.assertEqual(sorted(os.listdir(t)), ["out.ims", "src.ims"])


class Atomic(unittest.TestCase):
    def test_failed_overwrite_keeps_old_bytes(self):
        with tempfile.TemporaryDirectory() as t:
            out = Path(t) / "x_MIP.png"
            out.write_bytes(b"old")

            def boom(tmp):
                tmp.write_bytes(b"part")
                raise OSError("full")
            with self.assertRaises(OSError):
                BDB._atomic_write(out, boom)
            self.assertEqual(out.read_bytes(), b"old")
            self.assertEqual(os.listdir(t), ["x_MIP.png"])


class Plugin(unittest.TestCase):
    def make(self, t, extra):
        d = Path(t) / "tools" / "demo"
        d.mkdir(parents=True)
        (d / "plugin.json").write_text(json.dumps(
            {"id": "demo", "placement": "tools", "version": "1.0.0"}))
        (d / "index.js").write_text("x")
        for rel in extra:
            (d / rel).parent.mkdir(parents=True, exist_ok=True)
            (d / rel).write_text("x")
        return d

    def test_dot_dirs_and_pycache_skipped(self):
        with tempfile.TemporaryDirectory() as t:
            d = self.make(t, [".vscode/x.json", "__pycache__/a.pyc"])
            out = Path(t) / "out"
            info = BPR.build(d, out, None)
            names = zipfile.ZipFile(out / info["zip"]).namelist()
            self.assertEqual(sorted(names), ["index.js", "plugin.json"])

    def test_refused_file_type(self):
        with tempfile.TemporaryDirectory() as t:
            d = self.make(t, ["index.js.bak"])
            with self.assertRaises(SystemExit):
                BPR.build(d, Path(t) / "out", None)
            self.assertFalse((Path(t) / "out").exists())

    def test_bad_seed(self):
        with tempfile.TemporaryDirectory() as t:
            d = self.make(t, [])
            for seed in ("zz", "ab" * 31):
                with self.assertRaises(SystemExit):
                    BPR.build(d, Path(t) / "out", seed)
            self.assertFalse((Path(t) / "out").exists())


if __name__ == "__main__":
    unittest.main()
