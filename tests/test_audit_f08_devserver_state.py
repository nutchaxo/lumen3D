"""dev_server.py: theme value scrubbing, stats flush resilience, media name claim,
plugin-state locking, gallery thumbnail failures."""
import json
import shutil
import sys
import tempfile
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import dev_server as ds


class ScrubTests(unittest.TestCase):
    def test_comment_and_quotes(self):
        self.assertNotIn("/*", ds._scrub_css_value("Inter /* fallback"))
        self.assertNotIn("/*", ds._scrub_css_value("/*/*"))
        self.assertEqual(ds._scrub_css_value('"Inter'), "")
        self.assertEqual(ds._scrub_css_value("it's"), "")
        self.assertEqual(ds._scrub_css_value('"Inter", sans-serif'), '"Inter", sans-serif')
        blk = ds._theme_css_block(":root", {"--font-sans": "a/*b", "--x": '"Inter', "--y": "red"})
        self.assertTrue(blk.endswith("}\n"))
        self.assertIn("--y:red", blk)
        self.assertNotIn("--x", blk)


class StatsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self._orig = ds.STATS_FILE
        ds.STATS_FILE = self.tmp / "stats.json"
        ds._STATS_PENDING.clear()

    def tearDown(self):
        ds.STATS_FILE = self._orig
        ds._STATS_PENDING.clear()
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_failed_write_requeues(self):
        real = ds._atomic_write
        calls = {"n": 0}

        def flaky(*a, **k):
            calls["n"] += 1
            if calls["n"] == 1:
                raise OSError("locked")
            return real(*a, **k)
        ds._atomic_write = flaky
        try:
            with ds._STATS_LOCK:
                ds._STATS_PENDING[("global", "", "visits")] = 3
                ds._flush_stats_locked()
                self.assertEqual(ds._STATS_PENDING.get(("global", "", "visits")), 3)
                ds._flush_stats_locked()
        finally:
            ds._atomic_write = real
        self.assertEqual(json.loads(ds.STATS_FILE.read_text())["global"]["visits"], 3)

    def test_bad_stored_values(self):
        ds.STATS_FILE.write_text(json.dumps({"global": {"visits": "x"}, "daily": [], "datasets": None}))
        ds._record_event("visit")
        ds._flush_stats()
        self.assertEqual(ds._load_stats()["global"]["visits"], 1)
        ds.STATS_FILE.write_text(json.dumps({"global": "oops"}))
        ds._record_event("view", None)
        ds._flush_stats()
        self.assertEqual(ds._load_stats()["global"]["views"], 1)


class MediaTests(unittest.TestCase):
    def test_concurrent_same_name(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            names = []
            payloads = [bytes([i]) * 50 for i in range(8)]

            def go(b):
                names.append(ds._media_claim(tmp, "logo", "png", b))
            ts = [threading.Thread(target=go, args=(b,)) for b in payloads]
            [t.start() for t in ts]
            [t.join() for t in ts]
            self.assertEqual(len(set(names)), 8)
            self.assertEqual(sorted((tmp / n).read_bytes() for n in names), sorted(payloads))
            self.assertEqual([p.name for p in tmp.iterdir() if p.name.startswith(".tmp-")], [])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class PluginLockTests(unittest.TestCase):
    def test_parallel_toggles(self):
        tmp = Path(tempfile.mkdtemp())
        o_file, o_list = ds.DISABLED_PLUGINS_FILE, ds._list_plugins
        ds.DISABLED_PLUGINS_FILE = tmp / "disabled.json"
        paths = [f"tools/p{i}" for i in range(20)]
        ds._list_plugins = lambda *a, **k: [{"path": p, "placement": "tools"} for p in paths]
        try:
            ts = [threading.Thread(target=ds._set_plugin_enabled, args=(p, False)) for p in paths]
            [t.start() for t in ts]
            [t.join() for t in ts]
            self.assertEqual(set(ds._load_disabled_plugins()), set(paths))
        finally:
            ds.DISABLED_PLUGINS_FILE, ds._list_plugins = o_file, o_list
            shutil.rmtree(tmp, ignore_errors=True)


class GalleryThumbTests(unittest.TestCase):
    def test_thumb_write_failure_returns_none(self):
        try:
            from PIL import Image
        except Exception:
            print("SKIP Pillow missing")
            return
        tmp = Path(tempfile.mkdtemp())
        real = ds._atomic_write
        try:
            Image.new("RGB", (10, 10)).save(tmp / "a.png")

            def boom(*a, **k):
                raise OSError("read-only")
            ds._atomic_write = boom
            self.assertIsNone(ds._gallery_make_thumb(tmp, "a.png"))
        finally:
            ds._atomic_write = real
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
