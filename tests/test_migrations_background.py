"""Background data updates (web 1.101.0): a queued dataset is converted with no admin page
open, by api/migrations-cron.php on a PHP host (the host's cron, or an online cron service
calling the secret address) and by a thread or the same address on the Python server
(dataset_migrations.background_*). Checked on both backends, on copies of the same datasets:

* before any run the tab is told no runner came by (`active: false`, no last run);
* a dataset is queued only when it has something to convert and every step can run on the
  server (409 otherwise); queuing it again keeps its place;
* runs convert the queued datasets to the latest format, step after step, a run that finds
  another one working answers `busy`, and each run leaves its heartbeat: the tab then says
  the runner is active, and no longer when the last run is older than BG_ALIVE_S;
* a dataset that cannot be converted fails alone (its code kept), the others go on;
* the CLI entry point and the secret address (403 without it) are real runs;
* both twins describe the queue alike.

Run: python tests/test_migrations_background.py   (php ≥ 8.1 with GD, numpy, Pillow)
"""
import http.client
import json
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

try:
    import numpy  # noqa: F401
    import dataset_migrations as dm
    import format5 as f5
    import test_mig_php_parity as base
    from test_v3_py_migrations import make_3d
except Exception as exc:  # pragma: no cover
    print(f"SKIP: numpy/Pillow/dataset_migrations unavailable ({exc})")
    sys.exit(0)

PHP = base.PHP
DS, OTHER = "3d/SYN3", "3d/SYN4"
ENTRY_KEYS = {"dataset", "keepPrevious", "addedAt", "state", "updatedAt"}


def _py_migrate(ds, mid):
    dm.plan_job(ds, mid)
    while True:
        r = dm.unit_run(ds, mid, 20)
        if r["done"] >= r["total"]:
            break
    while not dm.finalize(ds, mid).get("complete"):
        pass


class Backend:
    """The background API of one backend on one deployment copy."""

    def __init__(self, tree, kind):
        self.tree, self.kind = tree, kind

    def call(self, action, body=None):
        if self.kind == "php":
            return self.tree.php_handle(action, body or {})
        self.tree.py()
        return dm.handle(action, {}, body or {})

    def view(self):
        if self.kind == "php":
            return self.tree.php([{"op": "bg_view"}])[0]
        self.tree.py()
        return dm.background_view()

    def run(self, seconds=25):
        if self.kind == "php":
            return self.tree.php([{"op": "bg_run", "seconds": seconds, "mode": "cli"}])[0]
        self.tree.py()
        return dm.background_run(seconds, "cli")

    def file(self):
        return self.tree.uploads / "migrations" / ".background.json"


@unittest.skipIf(PHP is None, "php not found")
class Background(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="lumen-bg-"))
        src = base.Tree(cls.tmp / "src")
        for t in ("3d", "2d", "live"):
            (src.data_web / t).mkdir(parents=True)
        src.uploads.mkdir(parents=True)
        src.private.mkdir(parents=True)
        src.py()
        make_3d(src.data_web, name="SYN3", X=140, Y=100, Z=24, C=1, voxel=(0.5, 0.5, 1.6))
        make_3d(src.data_web, name="SYN4", X=100, Y=80, Z=16, C=1, voxel=(0.5, 0.5, 1.6), seed=11)
        for ds in (DS, OTHER):
            for mid in ("m002-planes", "m003-layer-mips", "m004-bricks-v3"):
                _py_migrate(ds, mid)
        cls.src = src
        caps = src.php([{"op": "caps"}])[0]["migrations"]
        cls.php_can = caps["m005-matrix"]["available"] and caps["m006-q30"]["available"]

    @classmethod
    def tearDownClass(cls):
        dm.configure(ROOT)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def clone(self, name):
        dst = base.Tree(self.tmp / name)
        if dst.base.exists():
            shutil.rmtree(dst.base)
        shutil.copytree(self.src.base, dst.base)
        return dst

    def backends(self, tag):
        out = [Backend(self.clone(f"{tag}-py"), "py")]
        if self.php_can:
            out.append(Backend(self.clone(f"{tag}-php"), "php"))
        return out

    def test_queue_converts_and_reports_the_runner(self):
        views = {}
        for b in self.backends("conv"):
            with self.subTest(backend=b.kind):
                v0 = b.view()
                self.assertTrue(v0["supported"])
                self.assertEqual((v0["active"], v0["lastRunAgo"], v0["queue"]), (False, None, []))
                st, out = b.call("bg_add", {"dataset": DS})
                self.assertEqual(st, 200, out)
                self.assertEqual(set(out["queue"][0]), ENTRY_KEYS)
                added = out["queue"][0]["addedAt"]
                self.assertEqual(b.call("bg_add", {"dataset": OTHER})[0], 200)
                st, out = b.call("bg_add", {"dataset": DS})
                self.assertEqual([e["dataset"] for e in out["queue"]], [DS, OTHER], "queued again: its place is kept")
                self.assertEqual(out["queue"][0]["addedAt"], added)
                for _ in range(40):
                    r = b.run()
                    self.assertFalse(r["busy"])
                    q = b.view()["queue"]
                    if all(e["state"] == "done" for e in q):
                        break
                q = {e["dataset"]: e for e in b.view()["queue"]}
                for ds in (DS, OTHER):
                    self.assertEqual((q[ds]["state"], q[ds]["formatVersion"]), ("done", 6), q[ds])
                    b.tree.py()
                    self.assertIsNone(f5.bricks_problem(b.tree.data_web / ds, 6))
                    row = dm.dataset_status(*ds.split("/"), b.tree.data_web / ds)
                    self.assertEqual((row["formatVersion"], row["pending"]), (6, []))
                v = b.view()
                self.assertTrue(v["active"])
                self.assertLessEqual(v["lastRunAgo"], 120)
                self.assertEqual(v["lastRun"]["mode"], "cli")
                self.assertIsNotNone(v["lastRun"]["ended"])
                # An up-to-date dataset has nothing to queue.
                st, out = b.call("bg_add", {"dataset": DS})
                self.assertEqual((st, out.get("error")), (409, "not_applicable"))
                # The last run an hour ago: no runner any more.
                d = json.loads(b.file().read_text(encoding="utf-8"))
                d["heartbeat"]["at"] = (datetime.now(timezone.utc) - timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
                b.file().write_text(json.dumps(d), encoding="utf-8")
                v = b.view()
                self.assertFalse(v["active"])
                self.assertGreaterEqual(v["lastRunAgo"], 3500)
                views[b.kind] = v
        if len(views) == 2:
            self.assertEqual(sorted(views["py"]), sorted(views["php"]), "both twins describe the queue with the same keys")
            self.assertEqual(views["php"]["runner"], "cron")
            self.assertTrue(str(views["php"]["cliScript"]).endswith("/api/migrations-cron.php"))

    def test_a_broken_dataset_fails_alone(self):
        for b in self.backends("fail"):
            with self.subTest(backend=b.kind):
                self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
                self.assertEqual(b.call("bg_add", {"dataset": OTHER})[0], 200)
                (b.tree.data_web / DS / "bricks" / "manifest.json").write_text("{not json", encoding="utf-8")
                for _ in range(40):
                    b.run()
                    q = {e["dataset"]: e for e in b.view()["queue"]}
                    if q[OTHER]["state"] == "done" and q[DS]["state"] == "failed":
                        break
                q = {e["dataset"]: e for e in b.view()["queue"]}
                self.assertEqual((q[DS]["state"], q[DS]["error"]), ("failed", "not_applicable"), q[DS])
                self.assertEqual(q[OTHER]["state"], "done")
                st, out = b.call("bg_remove", {"dataset": DS})
                self.assertEqual(st, 200)
                self.assertEqual([e["dataset"] for e in out["queue"]], [OTHER])

    def test_one_run_at_a_time(self):
        b = Backend(self.clone("busy-py"), "py")
        b.call("bg_add", {"dataset": DS})
        self.assertTrue(dm._BG_RUN_LOCK.acquire(blocking=False))
        try:
            self.assertEqual(b.run()["busy"], True)
        finally:
            dm._BG_RUN_LOCK.release()

    def test_token(self):
        for b in self.backends("tok"):
            with self.subTest(backend=b.kind):
                self.assertFalse(b.view()["tokenSet"])
                st, out = b.call("bg_token")
                self.assertEqual(st, 200)
                token = out["token"]
                self.assertGreaterEqual(len(token), 32)
                self.assertTrue(b.view()["tokenSet"])
                self.assertNotIn(token, b.file().read_text(encoding="utf-8"), "only the hash is stored")
                if b.kind == "py":
                    self.assertTrue(dm.background_token_ok(token))
                    self.assertFalse(dm.background_token_ok(token[:-1] + ("0" if token[-1] != "0" else "1")))
                self.assertEqual(b.call("bg_token_clear")[0], 200)
                self.assertFalse(b.view()["tokenSet"])

    @unittest.skipUnless(sys.platform, "always")
    def test_php_entry_point_cli_and_address(self):
        if not self.php_can:
            self.skipTest("this PHP cannot run m005 / m006")
        tree = self.clone("entry-php")
        b = Backend(tree, "php")
        self.assertEqual(b.call("bg_add", {"dataset": OTHER})[0], 200)
        prepend = tree.base / "prepend.php"
        prepend.write_text("<?php\n" + "".join(f"define({k!r}, {str(v).replace(chr(92), '/')!r});\n" for k, v in
                                               (("LUMEN_DATA_WEB", tree.data_web), ("LUMEN_UPLOADS_DIR", tree.uploads),
                                                ("LUMEN_PRIVATE_DIR", tree.private))), encoding="utf-8")
        # The host's cron: the CLI form, a real run.
        r = subprocess.run([*PHP, "-d", f"auto_prepend_file={prepend}", str(ROOT / "api" / "migrations-cron.php"), "--seconds=20"],
                           capture_output=True, text=True, timeout=300)
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout[-500:])
        out = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertFalse(out["busy"])
        self.assertTrue(out["steps"], out)
        self.assertEqual(b.view()["lastRun"]["mode"], "cli")
        # An online cron service: the secret address through PHP's own web server.
        token = b.call("bg_token")[1]["token"]
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        srv = subprocess.Popen([*PHP, "-d", f"auto_prepend_file={prepend}", "-S", f"127.0.0.1:{port}", "-t", str(ROOT), str(ROOT / "router.php")],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(100):
                try:
                    socket.create_connection(("127.0.0.1", port), timeout=0.2).close()
                    break
                except OSError:
                    time.sleep(0.1)

            def get(path):
                conn = http.client.HTTPConnection("127.0.0.1", port, timeout=120)
                conn.request("GET", path)
                res = conn.getresponse()
                data = res.read()
                conn.close()
                return res.status, json.loads(data.decode() or "{}")
            self.assertEqual(get("/api/migrations-cron.php")[0], 403)
            self.assertEqual(get("/api/migrations-cron.php?token=" + "0" * 48)[0], 403)
            st, out = get("/api/migrations-cron.php?token=" + token)
            self.assertEqual(st, 200, out)
            self.assertFalse(out["busy"])
            self.assertEqual(b.view()["lastRun"]["mode"], "http")
        finally:
            srv.terminate()
            srv.wait(timeout=10)

    def test_python_address(self):
        import dev_server
        from http.server import ThreadingHTTPServer
        tree = self.clone("entry-py")
        saved = {k: getattr(dev_server, k) for k in ("DATA_WEB", "UPLOADS_DIR")}
        dev_server.DATA_WEB, dev_server.UPLOADS_DIR = tree.data_web, tree.uploads
        httpd = ThreadingHTTPServer(("127.0.0.1", 0), dev_server.AdminHandler)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        try:
            dev_server._migrations_bind()
            token = dm.background_token()["token"]
            dm.background_add(OTHER)

            def get(path):
                conn = http.client.HTTPConnection("127.0.0.1", httpd.server_address[1], timeout=120)
                conn.request("GET", path)
                res = conn.getresponse()
                data = res.read()
                conn.close()
                return res.status, json.loads(data.decode() or "{}")
            self.assertEqual(get("/api/migrations-cron.php")[0], 403)
            st, out = get("/api/migrations-cron.php?token=" + token)
            self.assertEqual(st, 200, out)
            self.assertTrue(out["steps"], out)
            self.assertEqual(dm.background_view()["lastRun"]["mode"], "http")
        finally:
            httpd.shutdown()
            httpd.server_close()
            for k, v in saved.items():
                setattr(dev_server, k, v)
            dm.configure(ROOT)


if __name__ == "__main__":
    unittest.main(verbosity=2)
