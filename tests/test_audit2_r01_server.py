"""Audit 2 group R01: session stamp on an unreadable credential, atomic password
change, plugin staging sweep restores a parked copy, update preflight, pivot lock."""
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import dev_server  # noqa: E402


class TestSessionUnreadableCredential(unittest.TestCase):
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
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_unreadable_file_refuses_but_keeps_session(self):
        tok = dev_server._new_session("admin")
        with mock.patch.object(dev_server, "_credential_stamp", return_value=""):
            self.assertIsNone(dev_server._get_session(tok))
        self.assertIn(tok, dev_server._SESSIONS)
        self.assertIsNotNone(dev_server._get_session(tok))

    def test_absent_file_drops_session(self):
        tok = dev_server._new_session("admin")
        dev_server.CRED_FILE.unlink()
        self.assertIsNone(dev_server._get_session(tok))
        self.assertNotIn(tok, dev_server._SESSIONS)

    def test_change_with_keep_token_is_one_step(self):
        tok = dev_server._new_session("admin")
        other = dev_server._new_session("admin")
        ok, st, pl = dev_server._change_credential("password-one", "password-two", keep_token=tok)
        self.assertTrue(ok, (st, pl))
        self.assertEqual(pl.get("revokedSessions"), 1)
        self.assertIsNotNone(dev_server._get_session(tok))
        self.assertIsNone(dev_server._get_session(other))


class TestStaleStagingSweep(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _old(self, p):
        t = time.time() - 7200
        os.utime(p, (t, t))

    def test_parked_previous_is_restored_not_deleted(self):
        d = self.tmp / ".mkt-abc"
        prev = d / "previous"
        prev.mkdir(parents=True)
        (prev / "plugin.json").write_text(json.dumps({"id": "foo", "placement": "tools"}))
        (prev / "index.js").write_text("x")
        self._old(d)
        dev_server._sweep_stale_staging(self.tmp, ".mkt-")
        self.assertTrue((self.tmp / "tools" / "foo" / "index.js").is_file())
        self.assertFalse(d.exists())

    def test_existing_target_means_plain_delete(self):
        (self.tmp / "tools" / "foo").mkdir(parents=True)
        d = self.tmp / ".mkt-abc"
        (d / "previous").mkdir(parents=True)
        (d / "previous" / "plugin.json").write_text(json.dumps({"id": "foo", "placement": "tools"}))
        self._old(d)
        dev_server._sweep_stale_staging(self.tmp, ".mkt-")
        self.assertFalse(d.exists())

    def test_unsafe_ids_are_kept_not_deleted(self):
        d = self.tmp / ".mkt-abc"
        (d / "previous").mkdir(parents=True)
        (d / "previous" / "plugin.json").write_text(json.dumps({"id": "..", "placement": "tools"}))
        self._old(d)
        dev_server._sweep_stale_staging(self.tmp, ".mkt-")
        self.assertTrue(d.exists())


class TestPreflightAndDocs(unittest.TestCase):
    def _report(self, plugins, disabled=()):
        compat = lambda v, decl: (decl != "never" or v == "1.0.0", "")  # noqa: E731
        with mock.patch.object(dev_server, "_list_plugins", return_value=plugins), \
                mock.patch.object(dev_server, "_load_disabled_plugins", return_value=list(disabled)), \
                mock.patch.object(dev_server, "_max_version", return_value="1.0.0"), \
                mock.patch.object(dev_server, "_compat_satisfies", side_effect=compat):
            return dev_server._update_preflight_report("2.0.0")

    def test_no_shader_installed_does_not_block(self):
        self.assertEqual(self._report([])["blocking"], [])

    def test_losing_the_only_shader_blocks(self):
        sh = {"path": "shaders/a", "placement": "shaders", "id": "a", "platformCompat": "never"}
        self.assertEqual([b["reason"] for b in self._report([sh])["blocking"]], ["no_render_mode"])

    def test_disabled_shader_does_not_block(self):
        sh = {"path": "shaders/a", "placement": "shaders", "id": "a", "platformCompat": "never"}
        self.assertEqual(self._report([sh], disabled=["shaders/a"])["blocking"], [])

    def test_rate_limited_listing_is_not_forced(self):
        name = "x"
        with mock.patch.object(dev_server, "_doc_parse", return_value={"ext": "pdf"}), \
                mock.patch.object(dev_server, "_docs_list",
                                  return_value={"error": "rate_limited", "docs": []}) as dl:
            self.assertIsNone(dev_server._doc_fetch(name))
        dl.assert_called_once_with()


class TestPivotLock(unittest.TestCase):
    def test_live_holder_prevents_second_run(self):
        d = Path(tempfile.mkdtemp())
        try:
            (d / "pivot.lock").write_text(json.dumps({"pid": os.getpid(), "startedAt": time.time()}))
            with mock.patch.object(dev_server, "_pivot_run") as run:
                self.assertEqual(dev_server._pivot_main(str(d / "journal.json")), 0)
            run.assert_not_called()
            self.assertTrue((d / "pivot.lock").exists())
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_stale_lock_is_taken_over(self):
        d = Path(tempfile.mkdtemp())
        try:
            (d / "pivot.lock").write_text(json.dumps({"pid": 2 ** 22 + 12345, "startedAt": time.time()}))
            with mock.patch.object(dev_server, "_pid_alive", return_value=False), \
                    mock.patch.object(dev_server, "_pivot_run", return_value=0) as run:
                dev_server._pivot_main(str(d / "journal.json"))
            run.assert_called_once()
        finally:
            shutil.rmtree(d, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
