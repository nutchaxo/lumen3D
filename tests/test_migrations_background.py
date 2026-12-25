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
* a step that throws anything fails its dataset alone (`internal_error`), and a run PHP kills
  (out of memory) is recorded — the address answers `run_failed` with the reason, the heartbeat
  and the dataset it was on say so, and the next call goes on with the others;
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
ENTRY_KEYS = {"dataset", "keepPrevious", "addedAt", "state", "replan", "updatedAt"}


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

    def run(self, seconds=25, defines=None):
        if self.kind == "php":
            return self.tree.php([{"op": "bg_run", "seconds": seconds, "mode": "cli"}], extra={"defines": defines} if defines else None)[0]
        self.tree.py()
        return dm.background_run(seconds, "cli")

    def file(self):
        return self.tree.uploads / "migrations" / ".background.json"


def _php_oom_runs_shutdown() -> bool:
    """Whether this PHP runs shutdown functions after memory exhaustion: 8.2+ does; 8.1 exits at
    once (status 1) and runs nothing, so there such a death is counted by the next run (`killed`)."""
    if PHP is None:
        return False
    code = "register_shutdown_function(function () { echo 'SHUT'; }); ini_set('memory_limit', '24M'); $w = str_repeat('x', 64 << 20);"
    r = subprocess.run([*PHP, "-r", code], capture_output=True, text=True, timeout=60)
    return "SHUT" in r.stdout


PHP_OOM_SHUTDOWN = _php_oom_runs_shutdown()


def _prepend(tree, defines=None) -> Path:
    """A PHP prepend pointing the engine at the tree (and, for a test, a hook of the runner)."""
    p = tree.base / "prepend.php"
    rows = [("LUMEN_DATA_WEB", tree.data_web), ("LUMEN_UPLOADS_DIR", tree.uploads), ("LUMEN_PRIVATE_DIR", tree.private)]
    rows += list((defines or {}).items())
    p.write_text("<?php\n" + "".join(f"define({k!r}, {str(v).replace(chr(92), '/')!r});\n" for k, v in rows), encoding="utf-8")
    return p


class _PhpWeb:
    """PHP's own web server on the repository, the engine pointed at a tree by a prepend."""

    def __init__(self, prepend, ini=()):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        self.proc = subprocess.Popen([*PHP, *[a for kv in ini for a in ("-d", kv)], "-d", f"auto_prepend_file={prepend}", "-S", f"127.0.0.1:{self.port}", "-t", str(ROOT), str(ROOT / "router.php")],
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", self.port), timeout=0.2).close()
                break
            except OSError:
                time.sleep(0.1)

    def get(self, path, timeout=120):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=timeout)
        conn.request("GET", path)
        res = conn.getresponse()
        data = res.read()
        conn.close()
        return res.status, json.loads(data.decode() or "{}")

    def close(self):
        self.proc.terminate()
        self.proc.wait(timeout=10)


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
        prepend = _prepend(tree)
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

    def test_a_step_that_throws_fails_alone(self):
        for b in self.backends("throw"):
            with self.subTest(backend=b.kind):
                self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
                self.assertEqual(b.call("bg_add", {"dataset": OTHER})[0], 200)
                real = dm._bg_step

                def failing(ds, *a, **k):
                    if ds == DS:
                        raise RuntimeError("injected failure")
                    return real(ds, *a, **k)
                if b.kind == "py":
                    dm._bg_step = failing
                try:
                    for _ in range(40):
                        r = b.run(defines={"LUMEN_MIG_BG_TEST_THROW": DS})
                        self.assertTrue(r["ok"], r)
                        q = {e["dataset"]: e for e in b.view()["queue"]}
                        if q[OTHER]["state"] == "done":
                            break
                finally:
                    dm._bg_step = real
                q = {e["dataset"]: e for e in b.view()["queue"]}
                self.assertEqual((q[DS]["state"], q[DS]["error"]), ("failed", "internal_error"), q[DS])
                self.assertIn("injected failure", q[DS]["detail"])
                # Where it happened, for an operator who has only the Data updates tab: file:line
                # (file names only) and the calls that led there.
                where = r"\(_migrations_bg\.php:\d+\) \| via " if b.kind == "php" else r"\(test_migrations_background\.py:\d+\) \| via "
                self.assertRegex(q[DS]["detail"], where)
                self.assertNotIn(ROOT.name, q[DS]["detail"], "file names only, no folder")
                self.assertEqual(q[OTHER]["state"], "done", q[OTHER])

    def test_a_long_message_keeps_where_it_happened(self):
        """A step's message of 5 000 characters (non-ASCII too) still leaves the location and the
        calls in the stored detail, within its cap, and the queue file stays valid JSON."""
        for b in self.backends("longmsg"):
            with self.subTest(backend=b.kind):
                self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
                real = dm._bg_step

                def failing(ds, *a, **k):
                    raise RuntimeError("é" * 5000)
                if b.kind == "py":
                    dm._bg_step = failing
                try:
                    b.run(seconds=2, defines={"LUMEN_MIG_BG_TEST_THROW": "long:" + DS})
                finally:
                    dm._bg_step = real
                d = json.loads(b.file().read_text(encoding="utf-8"))
                e = {x["dataset"]: x for x in d["queue"]}[DS]
                self.assertEqual(e["error"], "internal_error", e)
                self.assertRegex(e["detail"], r"\([\w.-]+\.(php|py):\d+\) \| via ")
                self.assertLessEqual(len(e["detail"].encode("utf-8") if b.kind == "php" else e["detail"]), 1500)

    def test_a_killed_run_is_retried_then_set_aside(self):
        """PHP kills the request (its time limit): the run is recorded, the dataset is tried again
        once (the unit resumes), set aside at the second death in a row; the next call goes past
        it; queued again, the error no longer shows."""
        if not self.php_can:
            self.skipTest("this PHP cannot run m005 / m006")
        tree = self.clone("fatal-php")
        b = Backend(tree, "php")
        self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
        self.assertEqual(b.call("bg_add", {"dataset": OTHER})[0], 200)
        token = b.call("bg_token")[1]["token"]
        web = _PhpWeb(_prepend(tree, {"LUMEN_MIG_BG_TEST_FATAL": "time:" + DS}))
        try:
            for death, fate, state in ((1, "retry", "queued"), (2, "failed", "failed")):
                st, out = web.get("/api/migrations-cron.php?token=" + token)
                self.assertEqual((st, out.get("error"), out.get("code"), out.get("fate")), (500, "run_failed", "time_limit", fate), out)
                self.assertRegex(out.get("reason", ""), r"Maximum execution time .*\(_migrations_bg\.php:\d+\)")
                self.assertNotIn(ROOT.name, out["reason"], "no folder of the server in the answer")
                v = b.view()
                err = v["lastRun"]["error"]
                self.assertEqual((err["code"], err["dataset"], err["fate"]), ("time_limit", DS, fate), v["lastRun"])
                q = {e["dataset"]: e for e in v["queue"]}
                self.assertEqual((q[DS]["state"], q[DS].get("deaths")), (state, death), q[DS])
            self.assertEqual(q[DS]["error"], "time_limit")
            # The next call goes past it.
            st, out = web.get("/api/migrations-cron.php?token=" + token)
            self.assertEqual(st, 200, out)
            self.assertTrue(any(s.get("dataset") == OTHER for s in out["steps"]), out)
            self.assertIsNone(b.view()["lastRun"]["error"], "a run that ends on its own clears the error")
        finally:
            web.close()
        # Queued again by hand: the error of that dataset no longer applies.
        web = _PhpWeb(_prepend(tree, {"LUMEN_MIG_BG_TEST_FATAL": "time:" + DS}))
        try:
            self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
            st, out = web.get("/api/migrations-cron.php?token=" + token)
            self.assertEqual((st, out.get("code"), out.get("fate")), (500, "time_limit", "retry"), out)
            self.assertEqual(b.view()["lastRun"]["error"]["dataset"], DS)
            self.assertEqual(b.call("bg_remove", {"dataset": DS})[0], 200)
            self.assertIsNone(b.view()["lastRun"]["error"], "taken out of the queue: its error goes too")
        finally:
            web.close()

    def test_out_of_memory_on_this_php(self):
        """Memory exhausted by small allocations, as a real step does. PHP 8.2+ runs the shutdown
        pass (it has the reserve to record): run_failed out_of_memory. PHP 8.1 exits at once and
        runs nothing: no answer from PHP, and the next run counts the death (`killed`)."""
        if not self.php_can:
            self.skipTest("this PHP cannot run m005 / m006")
        tree = self.clone("oom-php")
        b = Backend(tree, "php")
        self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
        token = b.call("bg_token")[1]["token"]
        web = _PhpWeb(_prepend(tree, {"LUMEN_MIG_BG_TEST_FATAL": DS}))
        try:
            try:
                st, out = web.get("/api/migrations-cron.php?token=" + token)
            except (http.client.HTTPException, ConnectionError, json.JSONDecodeError) as e:
                st, out = None, {"no_answer": repr(e)}
        finally:
            web.close()
        if PHP_OOM_SHUTDOWN:
            self.assertEqual((st, out.get("error"), out.get("code"), out.get("fate")), (500, "run_failed", "out_of_memory", "retry"), out)
            self.assertRegex(out.get("reason", ""), r"Allowed memory size .*\(_migrations_bg\.php:\d+\)")
            self.assertEqual(b.view()["lastRun"]["error"]["code"], "out_of_memory")
        else:
            self.assertNotEqual(out.get("error"), "run_failed", out)
            b.run(seconds=1.2)
            err = b.view()["lastRun"]["error"]
            self.assertEqual((err["code"], err["dataset"], err["fate"]), ("killed", DS, "retry"), err)

    def test_a_fatal_inside_a_queue_write_never_hangs(self):
        """PHP kills the request while it holds the lock of the queue file: the shutdown pass
        must not wait for that lock (the dead frame never releases it) — it records and
        answers, and the next run is not stuck behind a hung process."""
        if not self.php_can:
            self.skipTest("this PHP cannot run m005 / m006")
        tree = self.clone("edit-php")
        b = Backend(tree, "php")
        self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
        token = b.call("bg_token")[1]["token"]
        web = _PhpWeb(_prepend(tree, {"LUMEN_MIG_BG_TEST_FATAL": "edit-time:" + DS}))
        try:
            t0 = time.time()
            st, out = web.get("/api/migrations-cron.php?token=" + token, timeout=60)
            self.assertLess(time.time() - t0, 30)
            self.assertEqual((st, out.get("error"), out.get("code"), out.get("fate")), (500, "run_failed", "time_limit", "retry"), out)
            self.assertEqual(b.view()["lastRun"]["error"]["dataset"], DS)
            st, out = web.get("/api/migrations-cron.php?token=" + token, timeout=60)
            self.assertNotEqual(out.get("busy"), True, "a later run is not stuck behind the first")
        finally:
            web.close()

    def test_a_host_that_disables_functions_converts(self):
        """A hardened host disables the functions shared hosts commonly refuse — link() (bemine:
        finalize died at its last step), symlink, set_time_limit, ini_set, ini_get,
        ignore_user_abort, chmod, tempnam, disk space, getenv, error_log, DNS, curl_exec (PHP 8 throws an Error
        for each, @ or not): the address still converts the queue to the end, format 6."""
        if not self.php_can:
            self.skipTest("this PHP cannot run m005 / m006")
        tree = self.clone("hardened-php")
        b = Backend(tree, "php")
        self.assertEqual(b.call("bg_add", {"dataset": OTHER})[0], 200)
        token = b.call("bg_token")[1]["token"]
        disabled = ("link,symlink,ignore_user_abort,set_time_limit,ini_set,ini_get,chmod,tempnam,disk_free_space,disk_total_space,"
                    "getenv,error_log,gethostbynamel,dns_get_record,curl_exec")
        web = _PhpWeb(_prepend(tree), ini=(f"disable_functions={disabled}", "memory_limit=1024M", "max_execution_time=60"))
        try:
            for _ in range(60):
                st, out = web.get("/api/migrations-cron.php?token=" + token)
                self.assertEqual(st, 200, out)
                if {e["dataset"]: e for e in b.view()["queue"]}[OTHER]["state"] in ("done", "failed"):
                    break
        finally:
            web.close()
        e = {e["dataset"]: e for e in b.view()["queue"]}[OTHER]
        self.assertEqual((e["state"], e.get("formatVersion")), ("done", 6), e)

    def _edit_file(self, b, fn):
        d = json.loads(b.file().read_text(encoding="utf-8"))
        fn(d)
        b.file().write_text(json.dumps(d), encoding="utf-8")

    def test_a_silent_death_is_counted(self):
        """A run the host ended without PHP's shutdown pass leaves `current` set and no `ended`:
        the next run counts it as a death of that dataset (code `killed`), the second in a row
        sets it aside and the run goes on with the others."""
        for b in self.backends("silent"):
            with self.subTest(backend=b.kind):
                self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
                self.assertEqual(b.call("bg_add", {"dataset": OTHER})[0], 200)

                def died(deaths):
                    def put(d):
                        d["heartbeat"] = {"at": "2026-01-01T00:00:00Z", "mode": "cli", "ended": None, "current": DS}
                        for e in d["queue"]:
                            if e["dataset"] == DS:
                                e["state"], e["deaths"] = "running", deaths
                    return put
                self._edit_file(b, died(1))
                r = b.run()
                self.assertTrue(r["ok"], r)
                v = b.view()
                err = v["lastRun"]["error"]
                self.assertEqual((err["code"], err["dataset"], err["fate"]), ("killed", DS, "failed"), v["lastRun"])
                q = {e["dataset"]: e for e in v["queue"]}
                self.assertEqual((q[DS]["state"], q[DS]["error"], q[DS]["deaths"]), ("failed", "killed", 2), q[DS])
                self.assertTrue(any(s.get("dataset") == OTHER for s in r["steps"]), r)
                # A first death: kept queued, said so.
                self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
                self._edit_file(b, died(0))
                b.run(seconds=1.2)
                err = b.view()["lastRun"]["error"]
                self.assertEqual((err["code"], err["fate"]), ("killed", "retry"), err)

    def test_a_real_kill_is_counted(self):
        """The CLI runner killed from outside twice in a row on the same dataset: set aside."""
        if not self.php_can:
            self.skipTest("this PHP cannot run m005 / m006")
        tree = self.clone("kill-php")
        b = Backend(tree, "php")
        self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
        self.assertEqual(b.call("bg_add", {"dataset": OTHER})[0], 200)
        for _ in range(2):
            before = (json.loads(b.file().read_text(encoding="utf-8")).get("heartbeat") or {}).get("at")
            proc = subprocess.Popen([*PHP, "-d", f"auto_prepend_file={_prepend(tree, {'LUMEN_MIG_BG_TEST_FATAL': 'hang:' + DS})}",
                                     str(ROOT / "api" / "migrations-cron.php"), "--seconds=60"],
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                for _ in range(600):
                    # This run's own heartbeat (a new `at`), on the dataset: then kill it.
                    hb = json.loads(b.file().read_text(encoding="utf-8")).get("heartbeat") or {}
                    if hb.get("current") == DS and hb.get("at") != before:
                        break
                    time.sleep(0.05)
                self.assertEqual(hb.get("current"), DS, hb)
            finally:
                proc.kill()
                proc.wait(timeout=30)
        r = b.run()
        v = b.view()
        self.assertEqual((v["lastRun"]["error"]["code"], v["lastRun"]["error"]["fate"]), ("killed", "failed"), v["lastRun"])
        self.assertEqual({e["dataset"]: e for e in v["queue"]}[DS]["state"], "failed")
        self.assertTrue(any(s.get("dataset") == OTHER for s in r["steps"]), r)

    def test_one_run_lock_for_every_process_and_backend(self):
        """A PHP run works on a dataset: a Python run on the same tree (another process) answers
        busy and never reads that live run's heartbeat as a dead one (`killed`)."""
        if not self.php_can:
            self.skipTest("this PHP cannot run m005 / m006")
        tree = self.clone("lock-mixed")
        php, py = Backend(tree, "php"), Backend(tree, "py")
        self.assertEqual(php.call("bg_add", {"dataset": DS})[0], 200)
        proc = subprocess.Popen([*PHP, "-d", f"auto_prepend_file={_prepend(tree, {'LUMEN_MIG_BG_TEST_FATAL': 'hang:' + DS})}",
                                 str(ROOT / "api" / "migrations-cron.php"), "--seconds=60"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(600):
                hb = json.loads(php.file().read_text(encoding="utf-8")).get("heartbeat") or {} if php.file().is_file() else {}
                if hb.get("current") == DS:
                    break
                time.sleep(0.05)
            self.assertEqual(hb.get("current"), DS, hb)
            self.assertTrue(py.run(seconds=2)["busy"], "the PHP run holds the lock of every runner")
            hb2 = json.loads(php.file().read_text(encoding="utf-8"))["heartbeat"]
            self.assertEqual((hb2.get("current"), hb2.get("error")), (DS, None), hb2)
        finally:
            proc.kill()
            proc.wait(timeout=30)

    def test_a_crash_blames_only_a_live_entry(self):
        """A death recorded after the dataset's step ended (done, failed, taken out) leaves the
        entry as it is: no death counted, no fate."""
        for b in self.backends("blame"):
            with self.subTest(backend=b.kind):
                self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)

                def done(d):
                    d["heartbeat"] = {"at": "2026-01-01T00:00:00Z", "mode": "cli", "ended": None, "current": DS}
                    d["queue"][0]["state"] = "done"
                self._edit_file(b, done)
                msg = "Allowed memory size of 268435456 bytes exhausted (tried to allocate 20480 bytes)"
                if b.kind == "php":
                    out = b.tree.php([{"op": "bg_crash", "message": msg, "killed": True}])[0]
                else:
                    b.tree.py()
                    out = list(dm.background_crash(msg, killed=True))
                self.assertEqual((out[0], out[2]), ("out_of_memory", None), out)
                v = b.view()
                self.assertEqual(v["queue"][0]["state"], "done")
                self.assertIsNone(v["queue"][0].get("deaths"))
                self.assertEqual((v["lastRun"]["error"]["dataset"], v["lastRun"]["error"]["fate"]), (DS, None))

    def test_queued_again_plans_again(self):
        """Queued again, a dataset's next step plans again, which keeps its units and clears the
        count of request deaths of its units (journal.attempts): without it a unit that died
        twice answers unit_timeout after every retry."""
        for b in self.backends("replan"):
            with self.subTest(backend=b.kind):
                self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
                b.run(seconds=1.2)
                journals = [p for p in (b.tree.uploads / "migrations").glob("*.json")
                            if p.name != ".background.json" and json.loads(p.read_text(encoding="utf-8")).get("dataset") == DS]
                self.assertEqual(len(journals), 1, journals)
                j = json.loads(journals[0].read_text(encoding="utf-8"))
                self.assertEqual(j.get("state"), "running", j.get("state"))
                j["attempts"] = {"t0.k0.c0.z0.y0.x0": 2}
                journals[0].write_text(json.dumps(j), encoding="utf-8")
                self._edit_file(b, lambda d: d["queue"][0].update(state="failed", error="unit_timeout"))
                self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
                self.assertTrue(b.view()["queue"][0].get("replan"))
                r = b.run(seconds=1.2)
                self.assertEqual(r["steps"][0].get("action"), "plan", r)
                self.assertFalse(any(s.get("error") == "unit_timeout" for s in r["steps"]), r)
                if journals[0].is_file():   # a fast executor may have finished the job in the same run
                    self.assertNotIn("attempts", json.loads(journals[0].read_text(encoding="utf-8")))
                self.assertFalse(b.view()["queue"][0].get("replan"))

    def test_php_error_page_never_answers(self):
        """A host that displays PHP's errors and disables ini_set: a fatal is still answered as
        JSON (500 run_failed), never as PHP's HTML page with the server's folders and a 200."""
        if not self.php_can:
            self.skipTest("this PHP cannot run m005 / m006")
        tree = self.clone("display-php")
        b = Backend(tree, "php")
        self.assertEqual(b.call("bg_add", {"dataset": DS})[0], 200)
        token = b.call("bg_token")[1]["token"]
        web = _PhpWeb(_prepend(tree, {"LUMEN_MIG_BG_TEST_FATAL": "time:" + DS}),
                      ini=("disable_functions=ini_set", "display_errors=1"))
        try:
            st, out = web.get("/api/migrations-cron.php?token=" + token)
        finally:
            web.close()
        self.assertEqual((st, out.get("error"), out.get("code")), (500, "run_failed", "time_limit"), out)
        self.assertNotIn(ROOT.name, json.dumps(out))

    def test_cli_failures_exit_non_zero(self):
        """A cron line that checks the status sees every failure: the library cannot load."""
        tree = self.clone("cli-exit")
        api = tree.base / "api-nolib"
        shutil.copytree(ROOT / "api", api, ignore=shutil.ignore_patterns("_migrations_lib.php", "*.json"))
        r = subprocess.run([*PHP, "-d", f"auto_prepend_file={_prepend(tree)}", str(api / "migrations-cron.php"), "--seconds=5"],
                           capture_output=True, text=True, timeout=120)
        self.assertNotEqual(r.returncode, 0, r.stdout + r.stderr)
        # Only the entry point's own lines: PHP may log its own warning too (log_errors on CI).
        own = "\n".join(line for line in r.stderr.splitlines() if line.startswith("migrations-cron:"))
        self.assertIn('"error":"internal_error"', own, r.stderr)
        self.assertIn("_migrations_lib.php", own)
        self.assertNotIn(tree.base.name, own, "no folder of the server in the answer")

    def test_any_error_of_the_address_says_why(self):
        """An error before the run even starts (here: before the token check) is answered with
        its reason, folders cut to file names (the address is public)."""
        tree = self.clone("reason-php")
        for hook, words in (("LUMEN_MIG_CRON_TEST_THROW", "RuntimeException: injected before the token check in migrations-cron.php"),
                            ("LUMEN_MIG_CRON_TEST_FATAL", "Maximum execution time")):
            with self.subTest(hook=hook):
                web = _PhpWeb(_prepend(tree, {hook: "time" if hook == "LUMEN_MIG_CRON_TEST_FATAL" else "1"}))
                try:
                    st, out = web.get("/api/migrations-cron.php?token=whatever")
                finally:
                    web.close()
                self.assertEqual((st, out.get("error")), (500, "internal_error"), out)
                self.assertIn(words, out.get("reason", ""))
                self.assertRegex(out["reason"], r"\(migrations-cron\.php:\d+\)$")
                self.assertNotIn(ROOT.name, out["reason"], "no folder of the server in the answer")
                self.assertNotIn("api/", out["reason"].replace("\\", "/"))

    def test_entry_point_without_the_runner_says_so(self):
        """An update that left the runner out (or a library PHP still holds in its cache) is
        reported as `not installed`, never as a bare internal error."""
        tree = self.clone("missing-php")
        api = tree.base / "api-copy"
        shutil.copytree(ROOT / "api", api, ignore=shutil.ignore_patterns("_migrations_bg.php", "*.json"))
        r = subprocess.run([*PHP, "-d", f"auto_prepend_file={_prepend(tree)}", str(api / "migrations-cron.php"), "--seconds=5"],
                           capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn("not installed", r.stderr)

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
            # A run that fails outside any step: recorded by the run, the reason to the caller.
            real = dm._bg_time
            dm._bg_time = lambda *a: (_ for _ in ()).throw(RuntimeError("injected failure"))
            try:
                st, out = get("/api/migrations-cron.php?token=" + token)
            finally:
                dm._bg_time = real
            self.assertEqual((st, out.get("error"), out.get("code")), (500, "run_failed", "internal_error"), out)
            self.assertIn("RuntimeError: injected failure", out.get("reason", ""))
            self.assertEqual(dm.background_view()["lastRun"]["error"]["code"], "internal_error")
            # A failure the run never reached (its own code missing): internal_error, the reason.
            real = dm.background_run
            dm.background_run = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("not reached"))
            try:
                st, out = get("/api/migrations-cron.php?token=" + token)
            finally:
                dm.background_run = real
            self.assertEqual((st, out.get("error")), (500, "internal_error"), out)
            self.assertIn("RuntimeError: not reached", out.get("reason", ""))
            # An error before the run: internal_error with its reason, no folder in it.
            real_ok = dm.background_token_ok
            dm.background_token_ok = lambda *a: open(str(ROOT / "api" / "no-such-file.json"))
            try:
                st, out = get("/api/migrations-cron.php?token=" + token)
            finally:
                dm.background_token_ok = real_ok
            self.assertEqual((st, out.get("error")), (500, "internal_error"), out)
            self.assertIn("FileNotFoundError", out.get("reason", ""))
            self.assertIn("no-such-file.json", out["reason"])
            self.assertNotIn(ROOT.name, out["reason"], "no folder of the server in the answer")
        finally:
            httpd.shutdown()
            httpd.server_close()
            for k, v in saved.items():
                setattr(dev_server, k, v)
            dm.configure(ROOT)


if __name__ == "__main__":
    unittest.main(verbosity=2)
