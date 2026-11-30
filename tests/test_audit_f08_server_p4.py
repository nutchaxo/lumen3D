"""Credential-stamped sessions, unreadable-metadata rows, catalog gzip cache, padded site doc names."""
import gzip
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import dev_server  # noqa: E402


class TestSessionCredentialStamp(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.orig = dev_server.CRED_FILE
        dev_server.CRED_FILE = Path(self.tmp) / "admin_credential.json"
        dev_server._credential_stamp_reset()
        dev_server._write_credential_force("admin", "password-one")

    def tearDown(self):
        dev_server.CRED_FILE = self.orig
        dev_server._credential_stamp_reset()
        dev_server._SESSIONS.clear()

    def test_login_then_request(self):
        self.assertTrue(dev_server._check_credentials("admin", "password-one"))
        tok = dev_server._new_session("admin")
        self.assertIsNotNone(dev_server._get_session(tok))

    def test_change_password_keeps_caller_only(self):
        tok = dev_server._new_session("admin")
        other = dev_server._new_session("admin")
        ok, _st, _pl = dev_server._change_credential("password-one", "password-two")
        self.assertTrue(ok)
        # Before the revoke step both sessions carry the old stamp.
        dev_server._revoke_other_sessions(tok)
        self.assertIsNotNone(dev_server._get_session(tok))
        self.assertIsNone(dev_server._get_session(other))

    def test_out_of_band_rewrite_refused(self):
        tok = dev_server._new_session("admin")
        dev_server._write_credential_force("admin", "password-three")
        self.assertIsNone(dev_server._get_session(tok))

    def test_deleted_credential_refused(self):
        tok = dev_server._new_session("admin")
        dev_server.CRED_FILE.unlink()
        self.assertIsNone(dev_server._get_session(tok))

    def test_hash_upgrade_before_session_is_valid(self):
        import hashlib
        legacy = hashlib.sha256(b"password-one").hexdigest()
        rec = json.loads(dev_server.CRED_FILE.read_text("utf-8"))
        rec["password_pbkdf2"] = legacy
        dev_server.CRED_FILE.write_text(json.dumps(rec), "utf-8")
        dev_server._credential_stamp_reset()
        self.assertTrue(dev_server._check_credentials("admin", "password-one"))
        tok = dev_server._new_session("admin")
        self.assertIsNotNone(dev_server._get_session(tok))


class TestListAndCatalog(unittest.TestCase):
    def test_unreadable_and_bom_metadata(self):
        with tempfile.TemporaryDirectory() as tmp:
            orig = dev_server.DATA_WEB
            dev_server.DATA_WEB = Path(tmp)
            try:
                (Path(tmp) / "3d" / "bad").mkdir(parents=True)
                (Path(tmp) / "3d" / "bad" / "metadata.json").write_text("{trunc", "utf-8")
                (Path(tmp) / "3d" / "bom").mkdir(parents=True)
                (Path(tmp) / "3d" / "bom" / "metadata.json").write_bytes(
                    b"\xef\xbb\xbf" + json.dumps({"name": "Bom"}).encode())
                rows = {r["folderName"]: r for r in dev_server._list_datasets()}
                self.assertEqual(rows["bad"]["metadataError"], "unreadable")
                self.assertFalse(rows["bad"]["configured"])
                self.assertEqual(rows["bom"]["name"], "Bom")
                self.assertNotIn("metadataError", rows["bom"])
            finally:
                dev_server.DATA_WEB = orig

    def test_catalog_gzip_compressed_once(self):
        body = b"[" + b"1," * 5000 + b"2]"
        calls = []
        real = gzip.compress

        def counting(*a, **k):
            calls.append(1)
            return real(*a, **k)
        dev_server._CATALOG_GZ["etag"] = None
        dev_server.gzip.compress = counting
        try:
            a = dev_server._catalog_gzip(body, '"x"')
            b = dev_server._catalog_gzip(body, '"x"')
        finally:
            dev_server.gzip.compress = real
        self.assertEqual(a, b)
        self.assertEqual(len(calls), 1)
        self.assertEqual(gzip.decompress(a), body)


class TestSaveThumbnailMissing(unittest.TestCase):
    def test_missing_dataset_404_no_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            orig = dev_server.DATA_WEB
            dev_server.DATA_WEB = Path(tmp)
            try:
                png = ("data:image/png;base64,"
                       "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==")
                st, _ = dev_server._save_thumbnail_bytes("3d/ghost", png)
                self.assertEqual(st, 404)
                self.assertFalse((Path(tmp) / "3d" / "ghost").exists())
                st, _ = dev_server._gallery_delete_locked("3d/ghost", "a.png")
                self.assertEqual(st, 404)
                self.assertFalse((Path(tmp) / "3d" / "ghost").exists())
            finally:
                dev_server.DATA_WEB = orig


if __name__ == "__main__":
    unittest.main()
