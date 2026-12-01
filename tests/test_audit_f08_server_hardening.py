"""Python server hardening: pivot lock, cross-device preflight, plugin uninstall
and install rollback, no-store on /api JSON."""
import errno
import io
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import dev_server as ds


class PivotLock(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="f08-lock-"))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.root = self.tmp / "root"
        self.old = self.tmp / "old"
        self.staging = self.tmp / "staging"
        for d in (self.root, self.old, self.staging):
            d.mkdir()
        (self.root / "a.txt").write_text("NEW")
        (self.old / "a.txt").write_text("OLD")
        j = {"phase": "applying", "target": "9.9.9", "current": "1.0.0",
             "root": str(self.root), "staging": str(self.staging), "old": str(self.old),
             "plan": {"files": ["a.txt"], "deletions": []}, "applied": 1}
        self.journal = self.tmp / "pivot-journal.json"
        self.journal.write_text(json.dumps(j))
        self.p = [mock.patch.object(ds, "JOURNAL_FILE", self.journal),
                  mock.patch.object(ds, "CHANGELOG_DIR", self.root / "changelog")]
        for p in self.p:
            p.start()
            self.addCleanup(p.stop)

    def test_live_lock_blocks_reconcile(self):
        (self.tmp / "pivot.lock").write_text(json.dumps({"pid": os.getpid(), "startedAt": time.time()}))
        with self.assertRaises(SystemExit):
            ds._reconcile_pivot()
        self.assertTrue(self.journal.exists())
        self.assertEqual((self.root / "a.txt").read_text(), "NEW")

    def test_dead_or_old_lock_reconciles(self):
        (self.tmp / "pivot.lock").write_text(json.dumps({"pid": os.getpid(), "startedAt": time.time() - 99999}))
        ds._reconcile_pivot()
        self.assertFalse(self.journal.exists())
        self.assertEqual((self.root / "a.txt").read_text(), "OLD")

    def test_lock_take_is_exclusive(self):
        lock = self.tmp / "x.lock"
        self.assertTrue(ds._pivot_lock_take(lock))
        self.assertFalse(ds._pivot_lock_take(lock))


class PreflightCrossDevice(unittest.TestCase):
    def test_exdev_probe_raises_code(self):
        tmp = Path(tempfile.mkdtemp(prefix="f08-pf-"))
        self.addCleanup(shutil.rmtree, tmp, True)
        real = os.replace

        def fake(a, b):
            if ".xdev-" in str(a):
                raise OSError(errno.EXDEV, "cross-device")
            return real(a, b)
        with mock.patch.object(ds, "BACKUPS_DIR", tmp / "backups"), \
                mock.patch.object(ds, "ROOT", tmp), \
                mock.patch.object(ds, "JOURNAL_FILE", tmp / "backups" / "j.json"), \
                mock.patch.object(os, "replace", fake):
            with self.assertRaises(ds._UpdateError) as cm:
                ds._preflight_update({})
        self.assertEqual(cm.exception.code, "backups_cross_device")
        self.assertEqual([p.name for p in tmp.iterdir() if p.name.startswith(".lumen-xdev")], [])


class Uninstall(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="f08-un-"))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        (self.tmp / "tools" / "demo").mkdir(parents=True)
        (self.tmp / "tools" / "demo" / "plugin.json").write_text("{}")
        self.revoked = []
        self.p = [mock.patch.object(ds, "MODULES_DIR", self.tmp),
                  mock.patch.object(ds, "_revoke_plugin", lambda p: self.revoked.append(p) or (True, 200, {}))]
        for p in self.p:
            p.start()
            self.addCleanup(p.stop)

    def test_rename_failure_keeps_everything(self):
        with mock.patch.object(ds, "_rename_retry", side_effect=OSError("locked")):
            ok, st, pl = ds._uninstall_marketplace_plugin("tools/demo")
        self.assertEqual((ok, st, pl["error"]), (False, 500, "uninstall_incomplete"))
        self.assertTrue((self.tmp / "tools" / "demo" / "plugin.json").exists())
        self.assertEqual(self.revoked, [])

    def test_normal_uninstall_leaves_nothing(self):
        ok, st, _ = ds._uninstall_marketplace_plugin("tools/demo")
        self.assertTrue(ok)
        self.assertFalse((self.tmp / "tools" / "demo").exists())
        self.assertEqual([p.name for p in self.tmp.iterdir() if p.name.startswith(".mkt-trash")], [])
        self.assertEqual(self.revoked, ["tools/demo"])


if __name__ == "__main__":
    unittest.main()
