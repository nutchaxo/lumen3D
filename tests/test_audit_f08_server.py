"""dev_server.py: durable atomic writes, respawn argv, torn-tree check that ignores
operator-owned files, and writers that never replace a damaged metadata.json."""
import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import dev_server  # noqa: E402

PNG = bytes([0x89]) + b"PNG" + bytes([13, 10, 26, 10]) + bytes(16)


class TestAtomicWriteDurable(unittest.TestCase):
    def test_fsync_before_replace(self):
        tmp = tempfile.mkdtemp()
        events = []
        real_fsync, real_replace = os.fsync, dev_server._replace_retry
        os.fsync = lambda fd: events.append("fsync") or real_fsync(fd)
        dev_server._replace_retry = lambda a, b, *r, **k: events.append("replace") or real_replace(a, b, *r, **k)
        try:
            dev_server._atomic_write(Path(tmp) / "a.json", "{}")
            self.assertEqual(events[0], "fsync")
            self.assertLess(events.index("fsync"), events.index("replace"))
            events.clear()
            dev_server._atomic_write(Path(tmp) / "b.json", "{}", durable=False)
            self.assertNotIn("fsync", events)
        finally:
            os.fsync, dev_server._replace_retry = real_fsync, real_replace
            shutil.rmtree(tmp, ignore_errors=True)


class TestServeArgs(unittest.TestCase):
    def test_trust_flags_round_trip(self):
        ns = argparse.Namespace(host="127.0.0.1", port=8080, verbose=True,
                                dev_trust_local=True, trusted_proxy=["10.0.0.1", "10.0.0.2,10.0.0.0/24"],
                                pivot=None, check=False)
        argv = dev_server._serve_args_from(ns)
        self.assertEqual(argv[:4], ["--host", "127.0.0.1", "--port", "8080"])
        self.assertIn("--verbose", argv)
        self.assertIn("--dev-trust-local", argv)
        proxies = [argv[i + 1] for i, a in enumerate(argv) if a == "--trusted-proxy"]
        self.assertEqual(proxies, ["10.0.0.1", "10.0.0.2,10.0.0.0/24"])
        for internal in ("--pivot", "--check", "--root", "--set-password"):
            self.assertNotIn(internal, argv)

    def test_plain(self):
        ns = argparse.Namespace(host="h", port=1, verbose=False, dev_trust_local=False, trusted_proxy=[])
        self.assertEqual(dev_server._serve_args_from(ns), ["--host", "h", "--port", "1"])


class TestVerifyManifestSkipsOperatorFiles(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _tree(self, theme_bytes, index_bytes):
        (self.tmp / "config").mkdir(exist_ok=True)
        (self.tmp / "config" / "theme.css").write_bytes(theme_bytes)
        (self.tmp / "index.html").write_bytes(index_bytes)
        (self.tmp / "version.json").write_text(json.dumps({"web": "9.9.9", "files": {
            "config/theme.css": hashlib.sha256(b"release theme").hexdigest(),
            "index.html": hashlib.sha256(b"new").hexdigest()}}))

    def test_protected_file_may_differ(self):
        self.assertTrue(dev_server._is_protected_rel("config/theme.css"))
        self._tree(b"operator theme", b"new")
        self.assertTrue(dev_server._verify_tree_manifest(self.tmp, "9.9.9"))

    def test_torn_unprotected_file_still_fails(self):
        self._tree(b"operator theme", b"old")
        self.assertFalse(dev_server._verify_tree_manifest(self.tmp, "9.9.9"))


class TestMetadataWritersRefuseDamage(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self._o = dev_server.DATA_WEB
        dev_server.DATA_WEB = Path(self.tmp) / "DATA_WEB"
        self.ds = dev_server.DATA_WEB / "3d" / "demo"
        self.ds.mkdir(parents=True)
        self.meta = self.ds / "metadata.json"

    def tearDown(self):
        dev_server.DATA_WEB = self._o
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_corrupt_metadata_gallery_and_save(self):
        self.meta.write_bytes(b'{"dimensions": {"x": 1')
        before = self.meta.read_bytes()
        st, pl = dev_server._gallery_add("3d/demo", {"raw": PNG, "filename": "a.png"})
        self.assertEqual((st, pl.get("code")), (409, "metadata_unreadable"))
        self.assertFalse((self.ds / "gallery").exists())
        st, pl = dev_server._gallery_delete("3d/demo", "a.png")
        self.assertEqual(st, 409)
        st, pl = dev_server._save_dataset("3d/demo", {"name": "x"})
        # Same contract as api/datasets.php: 409, the text and the machine code.
        self.assertEqual((st, pl.get("error"), pl.get("code")),
                         (409, "Unreadable metadata", "metadata_unreadable"))
        self.assertEqual(self.meta.read_bytes(), before)

    def test_missing_metadata_is_not_recreated(self):
        st, _ = dev_server._gallery_add("3d/demo", {"raw": PNG, "filename": "a.png"})
        self.assertEqual(st, 404)
        self.assertEqual(dev_server._save_dataset("3d/demo", {"name": "x"})[0], 404)
        self.assertFalse(self.meta.exists())
        self.assertFalse((self.ds / "gallery").exists())

    def test_empty_object_is_readable(self):
        self.meta.write_text("{}", encoding="utf-8")
        self.assertEqual(dev_server._save_dataset("3d/demo", {"name": "x"})[0], 200)


if __name__ == "__main__":
    unittest.main()
