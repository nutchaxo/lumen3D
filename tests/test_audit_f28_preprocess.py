"""Pipeline orchestrator hardening: sibling imports under an isolated interpreter, swap
recovery after a metadata edit, strict reads, a guarded rollback, a slab-wise thumbnail MIP.

Run: python -m unittest tests.test_audit_f28_preprocess
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
PRE = ROOT / "preprocess"
sys.path.insert(0, str(PRE))
import run_preprocess as rp  # noqa: E402


def _mk(root, files):
    for rel, text in files.items():
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")


class IsolatedInterpreter(unittest.TestCase):
    def test_sibling_module_imports_under_safe_path(self):
        code = ("import runpy,sys;runpy.run_path(sys.argv[1], run_name='lumen_probe');"
                "import tracking_sources;print('ok')")
        out = subprocess.run([sys.executable, "-P", "-c", code, str(PRE / "run_preprocess.py")],
                             capture_output=True, text=True, cwd=tempfile.gettempdir())
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn("ok", out.stdout)


class SwapRecovery(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen_f28_"))
        self.final = self.tmp / "ds"

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_metadata_edited_after_commit_keeps_new_entries(self):
        staged = {"dimensions": {"x": 1}, "volumeSources": [{"a": 1}]}
        _mk(self.final, {"bricks.pre-swap/m": "old", "bricks/m": "new",
                         "metadata.json": json.dumps({**staged, "hidden": True})})
        rp.atomic_write_json(self.final / rp.SWAP_MARKER, {
            "metadataSha256": "0" * 64, "previousMetadataSha256": "1" * 64,
            "fingerprint": rp._pipeline_fingerprint(staged), "entries": ["bricks"]})
        rp.recover_interrupted_publish(self.final)
        self.assertEqual((self.final / "bricks" / "m").read_text(), "new")
        self.assertFalse((self.final / "bricks.pre-swap").exists())

    def test_previous_metadata_hash_means_not_committed(self):
        _mk(self.final, {"bricks.pre-swap/m": "old", "bricks/m": "new", "metadata.json": "{}"})
        rp.atomic_write_json(self.final / rp.SWAP_MARKER, {
            "metadataSha256": "0" * 64,
            "previousMetadataSha256": rp._sha256_file(self.final / "metadata.json"),
            "fingerprint": "x", "entries": ["bricks"]})
        rp.recover_interrupted_publish(self.final)
        self.assertEqual((self.final / "bricks" / "m").read_text(), "old")

    def test_crash_before_commit_with_edited_metadata_rolls_back(self):
        staged = {"dimensions": {"x": 1}, "volumeSources": [{"a": 1}]}
        fp = rp._pipeline_fingerprint(staged)
        # same file re-run: the old and the new run share a fingerprint; planes was not installed
        _mk(self.final, {"bricks.pre-swap/m": "old", "bricks/m": "new",
                         "planes.pre-swap/m": "oldp",
                         "metadata.json": json.dumps({**staged, "hidden": True})})
        rp.atomic_write_json(self.final / rp.SWAP_MARKER, {
            "metadataSha256": "0" * 64, "previousMetadataSha256": "1" * 64,
            "fingerprint": fp, "previousFingerprint": fp,
            "installing": ["bricks", "planes"], "entries": ["bricks", "planes"]})
        rp.recover_interrupted_publish(self.final)
        self.assertEqual((self.final / "bricks" / "m").read_text(), "old")
        self.assertEqual((self.final / "planes" / "m").read_text(), "oldp")

    def test_unreadable_marker_is_kept(self):
        _mk(self.final, {"bricks.pre-swap/m": "old", rp.SWAP_MARKER: "{not json"})
        with self.assertRaises(ValueError):
            rp.recover_interrupted_publish(self.final)
        self.assertTrue((self.final / rp.SWAP_MARKER).exists())
        self.assertTrue((self.final / "bricks.pre-swap").exists())


class StrictRead(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen_f28_"))
        self.final = self.tmp / "DATA_WEB" / "3d" / "ds"
        self.stage = self.tmp / "temp" / "stage" / "3d" / "ds"

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_absent_is_none_and_permission_error_is_retried(self):
        self.assertIsNone(rp.read_json_strict(self.tmp / "nope.json"))
        f = self.tmp / "a.json"
        f.write_text('{"k": 1}', encoding="utf-8")
        real = Path.read_text
        calls = {"n": 0}

        def flaky(self_, *a, **k):
            calls["n"] += 1
            if calls["n"] <= 2:
                raise PermissionError(5, "denied")
            return real(self_, *a, **k)

        with mock.patch.object(Path, "read_text", flaky), mock.patch.object(rp.time, "sleep"):
            self.assertEqual(rp.read_json_strict(f), {"k": 1})

    def test_unreadable_published_metadata_stops_the_publish_with_stage_intact(self):
        _mk(self.final, {"metadata.json": json.dumps({"hidden": True}), "bricks/m": "old"})
        _mk(self.stage, {"metadata.json": "{}", "bricks/m": "new"})
        with mock.patch.object(rp, "read_json_strict", side_effect=PermissionError(5, "denied")):
            with self.assertRaises(rp.PublishError) as cm:
                rp.publish_dataset(self.stage, self.final)
        self.assertTrue(cm.exception.stage_intact)
        self.assertTrue(cm.exception.published_intact)
        self.assertEqual((self.final / "bricks" / "m").read_text(), "old")


class CorruptPublishedMetadata(unittest.TestCase):
    def test_unparseable_metadata_drops_curation_and_publishes(self):
        tmp = Path(tempfile.mkdtemp(prefix="lumen_f28_"))
        try:
            final, stage = tmp / "DATA_WEB" / "3d" / "ds", tmp / "temp" / "stage" / "3d" / "ds"
            _mk(final, {"metadata.json": "{not json", "bricks/m": "old"})
            _mk(stage, {"metadata.json": "{}", "bricks/m": "new"})
            rp.publish_dataset(stage, final)
            self.assertEqual((final / "bricks" / "m").read_text(), "new")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class GuardedRollback(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen_f28_"))
        self.final = self.tmp / "DATA_WEB" / "3d" / "ds"
        self.stage = self.tmp / "temp" / "stage" / "3d" / "ds"

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_failed_restore_keeps_marker_and_recovers_next_run(self):
        _mk(self.final, {"metadata.json": json.dumps({"v": "old"}), "bricks/m": "old"})
        _mk(self.stage, {"metadata.json": json.dumps({"v": "new"}), "bricks/m": "new"})
        real_rename = rp._rename

        def rename(src, dst, patience_s=None):
            if str(src).endswith(rp.SWAP_SUFFIX):
                raise PermissionError(5, "held")
            return real_rename(src, dst, patience_s)

        real_replace = rp.os.replace

        def replace(src, dst, *a, **k):
            if Path(dst) == self.final / "metadata.json":
                raise OSError("boom")
            return real_replace(src, dst, *a, **k)

        with mock.patch.object(rp, "_rename", rename), \
                mock.patch.object(rp.os, "replace", replace):
            with self.assertRaises(rp.PublishError) as cm:
                rp.publish_dataset(self.stage, self.final)
        self.assertFalse(cm.exception.published_intact, str(cm.exception))
        self.assertTrue(cm.exception.stage_intact)
        self.assertTrue((self.final / rp.SWAP_MARKER).exists())
        self.assertTrue((self.stage / "bricks" / "m").exists())
        rp.recover_interrupted_publish(self.final)
        self.assertEqual((self.final / "bricks" / "m").read_text(), "old")
        self.assertFalse((self.final / rp.SWAP_MARKER).exists())


class ThumbnailSlabs(unittest.TestCase):
    def test_mip_matches_whole_volume_max(self):
        try:
            import numpy as np
            from PIL import Image  # noqa: F401
        except ImportError:
            print("SKIP numpy/Pillow not installed")
            return
        tmp = Path(tempfile.mkdtemp(prefix="lumen_f28_"))
        try:
            D, h, w = 150, 12, 20
            rng = np.random.default_rng(3)
            vol = rng.integers(0, 256, size=(D, h, w), dtype=np.uint8)
            vol.tofile(str(tmp / "t000_c0_lod0.bin"))
            meta = {"n_channels": 1, "depth": D,
                    "lod_levels": [{"lod": 0, "width": w, "height": h, "depth": D}]}
            out = tmp / "out"
            out.mkdir()
            from PIL import Image
            seen = []
            real_fromarray = Image.fromarray

            def spy(arr, *a, **k):
                seen.append(np.array(arr))
                return real_fromarray(arr, *a, **k)

            with mock.patch.object(Image, "fromarray", spy):
                rp.build_thumbnail(tmp, out, meta)
            got = np.asarray(Image.open(out / "thumbnail.webp").convert("RGB"))
            self.assertEqual(got.shape, (512, 512, 3))
            # the composite is the false colour of the whole-volume max, partial last slab included
            norm = vol.max(axis=0).astype(np.float32) / 255.0
            expected = np.zeros((h, w, 3), dtype=np.float32)
            for k in range(3):
                expected[:, :, k] += norm * rp.THUMB_COLORS[0][k]
            self.assertTrue(np.array_equal(seen[0], np.clip(expected, 0, 255).astype(np.uint8)))
            # a size mismatch skips the channel instead of raising
            (tmp / "t000_c0_lod0.bin").write_bytes(b"\0" * 10)
            (out / "thumbnail.webp").unlink()
            rp.build_thumbnail(tmp, out, meta)
            self.assertFalse((out / "thumbnail.webp").exists())
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
