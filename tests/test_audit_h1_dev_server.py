"""dev_server.py follow-ups: stats quarantine, exact media names, forwarded hops,
create-only page saves, titles, plugin operation lock."""
import hashlib
import shutil
import sys
import tempfile
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import dev_server as ds


class DevServerFollowUps(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_normalize_hop(self):
        self.assertEqual(ds._normalize_hop("198.51.100.7:4431"), "198.51.100.7")
        self.assertEqual(ds._normalize_hop("[2001:db8::1]:443"), "2001:db8::1")
        self.assertEqual(ds._normalize_hop("[2001:db8::1]"), "2001:db8::1")
        self.assertEqual(ds._normalize_hop("2001:db8::1"), "2001:db8::1")
        self.assertEqual(ds._normalize_hop("garbage"), "garbage")

    def test_private_rel(self):
        self.assertTrue(ds._is_private_rel("api/.sessions"))
        self.assertTrue(ds._is_private_rel("api/.locks/x"))
        self.assertFalse(ds._is_private_rel("api/.htaccess"))
        self.assertFalse(ds._is_private_rel("api/auth.php"))

    def test_media_exact_name(self):
        self.assertEqual(ds._media_exact_name("Mixed Case.PNG"), "Mixed Case.PNG")
        for bad in ("", ".hidden.png", "a/b.png", "a\b.png", "noext", "x.exe", "a\x01.png"):
            self.assertIsNone(ds._media_exact_name(bad), bad)

    def test_corrupt_stats_kept_once(self):
        orig = ds.STATS_FILE
        ds.STATS_FILE = self.tmp / "stats.json"
        try:
            ds.STATS_FILE.write_bytes(b"{not json")
            d = ds._read_stats_file(for_write=True)
            ds._read_stats_file(for_write=True)
            self.assertEqual(d["datasets"], {})
            keep = list(self.tmp.glob("stats.json.corrupt-*"))
            self.assertEqual(len(keep), 1)
            self.assertTrue(keep[0].name.endswith(hashlib.sha256(b"{not json").hexdigest()[:12]))
        finally:
            ds.STATS_FILE = orig

    def test_plugin_busy(self):
        self.assertTrue(ds._PLUGIN_OP_LOCK.acquire(blocking=False))
        try:
            res = []
            t = threading.Thread(target=lambda: res.append(ds._install_marketplace_plugin("x", "p")))
            t.start()
            t.join()
            self.assertEqual(res[0], (False, 409, {"error": "plugin_busy"}))
            self.assertEqual(ds._uninstall_marketplace_plugin("tools/x"), (False, 409, {"error": "plugin_busy"}))
        finally:
            ds._PLUGIN_OP_LOCK.release()

    def test_titles(self):
        self.assertTrue(ds._site_valid_title(None))
        self.assertTrue(ds._site_valid_title({"en": "A", "fr": "B"}))
        self.assertFalse(ds._site_valid_title(5))
        self.assertFalse(ds._site_valid_title({"bad key!": "x"}))
        self.assertFalse(ds._site_valid_title({"en": 3}))
        self.assertFalse(ds._validate_page_doc({"title": ["x"]})[0])


if __name__ == "__main__":
    unittest.main()
