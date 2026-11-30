"""dev_server.py audit 3 / P1: docs listing live-fetch marker, gallery 404 code,
trust store write failures, password change stamp."""
import json
import shutil
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import dev_server as ds

GOOD = [{"type": "file", "name": "261101 - Spec - EN.pdf", "size": 1}]


class DocsTests(unittest.TestCase):
    def setUp(self):
        self._cache = dict(ds._DOCS_CACHE)
        self._get = ds._http_get_json
        ds._DOCS_CACHE.clear()
        ds._DOCS_CACHE.update({"at": 0.0, "payload": None})
        self.calls = 0

    def tearDown(self):
        ds._DOCS_CACHE.clear()
        ds._DOCS_CACHE.update(self._cache)
        ds._http_get_json = self._get

    def _down(self, *a, **k):
        self.calls += 1
        raise urllib.error.URLError("down")

    def test_live_error_triggers_no_second_call(self):
        ds._http_get_json = self._down
        self.assertIsNone(ds._doc_fetch("261101 - Spec - EN.pdf"))
        self.assertEqual(self.calls, 1)

    def test_cached_error_is_retried_once(self):
        ds._http_get_json = self._down
        ds._docs_list()
        self.assertEqual(self.calls, 1)
        ds._http_get_json = lambda *a, **k: (setattr(self, "calls", self.calls + 1), GOOD)[1]
        # the cached failure must not hide the document: forced re-list finds it
        self.assertIn("261101 - Spec - EN.pdf",
                      {v["file"] for d in (ds._docs_list(force=True))["docs"] for v in d["versions"]})
        self.assertEqual(self.calls, 2)

    def test_stale_marker_survives_cache_hits(self):
        ds._http_get_json = lambda *a, **k: GOOD
        self.assertNotIn("stale", ds._docs_list())
        ds._http_get_json = self._down
        self.assertTrue(ds._docs_list(force=True).get("stale"))
        self.assertTrue(ds._docs_list().get("stale"))  # cache hit in the error TTL
        self.assertEqual(self.calls, 1)


class GalleryTests(unittest.TestCase):
    def test_missing_dataset_code(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            meta, problem = ds._gallery_read_meta(tmp / "metadata.json")
            self.assertIsNone(meta)
            self.assertEqual(problem[0], 404)
            self.assertEqual(problem[1], {"error": "Dataset not found", "code": "dataset_not_found"})
            (tmp / "metadata.json").write_text("[]", encoding="utf-8")
            self.assertEqual(ds._gallery_read_meta(tmp / "metadata.json")[1][1]["code"], "metadata_unreadable")
            orig = ds._safe_dataset_dir
            ds._safe_dataset_dir = lambda _id: ("3d", "x", tmp / "absent")
            try:
                st, pl = ds._gallery_add_locked("3d/x", {"image": "data:image/png;base64,AA=="})
                self.assertEqual((st, pl.get("code")), (404, "dataset_not_found"))
                st, pl = ds._gallery_delete_locked("3d/x", "a.png")
                self.assertEqual((st, pl.get("code")), (404, "dataset_not_found"))
            finally:
                ds._safe_dataset_dir = orig
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class TrustTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self._tf, self._aw = ds.TRUST_FILE, ds._atomic_write
        ds.TRUST_FILE = self.tmp / "plugin-trust.json"

    def tearDown(self):
        ds.TRUST_FILE, ds._atomic_write = self._tf, self._aw
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _boom(self, *a, **k):
        raise OSError("disk full")

    def test_save_returns_bool_and_epoch(self):
        e = ds._TRUST_EPOCH
        self.assertTrue(ds._save_trust_store([{"path": "tools/x"}]))
        self.assertEqual(ds._TRUST_EPOCH, e + 1)
        ds._atomic_write = self._boom
        self.assertFalse(ds._save_trust_store([]))
        self.assertEqual(ds._TRUST_EPOCH, e + 1)

    def test_revoke_failure_is_500(self):
        ds._save_trust_store([{"path": "tools/x"}])
        e = ds._TRUST_EPOCH
        ds._atomic_write = self._boom
        self.assertEqual(ds._revoke_plugin("tools/x"), (False, 500, {"error": "trust_write_failed"}))
        self.assertEqual(ds._TRUST_EPOCH, e)
        ds._atomic_write = self._aw
        self.assertEqual(ds._revoke_plugin("tools/x")[:2], (True, 200))
        self.assertEqual(ds._revoke_plugin("tools/x")[:2], (False, 404))


class PasswordStampTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self._cf = ds.CRED_FILE
        ds.CRED_FILE = self.tmp / "admin_credential.json"
        ds._credential_stamp_reset()
        self._hp = ds._harden_perms
        self._sessions = dict(ds._SESSIONS)

    def tearDown(self):
        ds.CRED_FILE = self._cf
        ds._harden_perms = self._hp
        ds._SESSIONS.clear()
        ds._SESSIONS.update(self._sessions)
        ds._credential_stamp_reset()
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_stamp_from_record_without_reread_and_hardening_outside_lock(self):
        ok, _, _ = ds._setup_credential("admin", "password-one")
        self.assertTrue(ok)
        ds._SESSIONS["tok"] = {"username": "admin", "expires": 9e12, "csrf": "c",
                               "cred": ds._credential_stamp()}
        held = []
        ds._harden_perms = lambda p: held.append(ds._SESSIONS_LOCK._is_owned())
        real_load = ds._load_credential
        state = {"after": False}

        def load():
            if state["after"]:
                return None  # a transient read failure after the write
            return real_load()
        ds._load_credential = load
        real_verify = ds._verify_password
        try:
            ok, st, pl = None, None, None
            ds._verify_password = lambda *a: True
            orig_write = ds._atomic_write

            def write(*a, **k):
                orig_write(*a, **k)
                state["after"] = True
            ds._atomic_write = write
            try:
                ok, st, pl = ds._change_credential("password-one", "password-two", keep_token="tok")
            finally:
                ds._atomic_write = orig_write
            self.assertEqual((ok, st), (True, 200))
            self.assertEqual(held, [False])
            self.assertIsNotNone(ds._get_session("tok"))
        finally:
            ds._load_credential = real_load
            ds._verify_password = real_verify


if __name__ == "__main__":
    unittest.main()
