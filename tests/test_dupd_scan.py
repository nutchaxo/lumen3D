"""The progressive scan of the Data updates tab: `scan_list` + `scan_rows` (web 1.100.0).

`status` answers every dataset in one request, so the tab could show nothing until the last
row was read. The scan names every dataset first (`scan_list`: nothing is opened) and then reads
rows a few at a time (`scan_rows`), which is what gives the tab a real progress bar, the name of
the dataset being read and a list that fills while it works. Checked on both backends:

* the listing holds the same ids, in the same order, as `status`, with the same registry,
  latest format and capability; hidden folders, odd names and plain files are left out;
* `scan_rows` rows equal the `status` rows (nothing volatile), in the order asked;
* a vanished or malformed id answers `{id, gone: true}` and never fails the request;
* a request names 1–16 datasets, no more, no fewer (400 `bad_dataset`);
* a spent time budget stops after at least one row and hands the ids it did not reach back in
  `rest` (so a cold cache on a slow disk never outlasts a request);
* on the Python server the two actions are GET + admin session only.

Run: py -3.12 tests/test_dupd_scan.py
"""
import http.client
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
try:
    import dataset_migrations as dm
    import test_mig_php_parity as base
except Exception as exc:  # pragma: no cover
    print(f"SKIP: numpy/Pillow/dataset_migrations unavailable ({exc})")
    sys.exit(0)

VOLATILE = ("createdAt", "updatedAt", "assembledAt")


def strip(d):
    if isinstance(d, dict):
        return {k: strip(v) for k, v in d.items() if k not in VOLATILE}
    if isinstance(d, list):
        return [strip(v) for v in d]
    return d


def make_root(root: Path):
    """Two real volume datasets, a photograph (metadata only), a bricks-less volume and the noise
    a scan must ignore: a hidden folder, a name the id grammar refuses, a plain file."""
    data_web = root / "DATA_WEB"
    for t in ("3d", "2d", "live"):
        (data_web / t).mkdir(parents=True, exist_ok=True)
    base.build_dataset(data_web, "3d", "alpha", {0: [base.make_volume(3, 140, 100, 40)]})
    base.build_dataset(data_web, "3d", "Beta", {0: [base.make_volume(4, 130, 90, 36)]})
    (data_web / "3d" / "gamma-nobricks").mkdir()
    (data_web / "3d" / "gamma-nobricks" / "metadata.json").write_text(json.dumps({"name": "Gamma"}), encoding="utf-8")
    (data_web / "2d" / "photo").mkdir()
    (data_web / "2d" / "photo" / "metadata.json").write_text(json.dumps({"name": "A photograph", "type": "2d"}), encoding="utf-8")
    (data_web / "3d" / ".hidden").mkdir()
    (data_web / "3d" / "bad name").mkdir()
    (data_web / "3d" / "stray-file.txt").write_text("x", encoding="utf-8")
    return data_web


IDS = ["3d/alpha", "3d/Beta", "3d/gamma-nobricks", "2d/photo"]


def link_outside(root: Path):
    """DATA_WEB/3d/linked -> a folder outside DATA_WEB (a symlink, or a junction on Windows); None if neither can be made."""
    outside = root / "elsewhere" / "linked"
    outside.mkdir(parents=True)
    (outside / "metadata.json").write_text(json.dumps({"name": "Linked"}), encoding="utf-8")
    link = root / "DATA_WEB" / "3d" / "linked"
    try:
        os.symlink(outside, link, target_is_directory=True)
        return link
    except (OSError, NotImplementedError):
        pass
    if os.name == "nt":
        r = subprocess.run(["cmd", "/c", "mklink", "/J", str(link), str(outside)], capture_output=True, text=True)
        if r.returncode == 0:
            return link
    return None


class TwinConstants(unittest.TestCase):
    """The numbers the two backends and the page agree on are written in three places."""

    def test_php_and_js_use_the_same_limits_and_actions(self):
        php = (ROOT / "api" / "_migrations_lib.php").read_text(encoding="utf-8")
        m = re.search(r"const LUMEN_MIG_SCAN_ROWS_MAX = (\d+);", php)
        self.assertEqual(int(m.group(1)), dm.SCAN_ROWS_MAX)
        m = re.search(r"const LUMEN_MIG_READ_ACTIONS = \[([^\]]*)\];", php)
        self.assertEqual(tuple(re.findall(r"'(\w+)'", m.group(1))), dm.READ_ACTIONS)
        js = (ROOT / "js" / "pages" / "admin" / "dupd-scan.js").read_text(encoding="utf-8")
        m = re.search(r"export const SCAN_BATCH_MAX = (\d+);", js)
        self.assertEqual(int(m.group(1)), dm.SCAN_ROWS_MAX, "the page never asks for more rows than a server reads")


class PythonEngine(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen-scan-py-"))
        self.tree = base.Tree(self.tmp)
        make_root(self.tmp)
        self.dm = self.tree.py()

    def tearDown(self):
        self.dm.SCAN_BUDGET_S = 6.0
        self.dm.configure(ROOT)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_list_matches_status_and_skips_noise(self):
        out = self.dm.scan_list()
        full = self.dm.status()
        # The listing is sorted by type (3d, 2d, live) and then case-insensitively by name.
        self.assertEqual([d["id"] for d in out["datasets"]], ["3d/alpha", "3d/Beta", "3d/gamma-nobricks", "2d/photo"])
        self.assertEqual([d["id"] for d in out["datasets"]], [d["id"] for d in full["datasets"]])
        self.assertEqual(out["datasets"][0], {"id": "3d/alpha", "type": "3d", "folder": "alpha"})
        for k in ("latest", "migrations", "server"):
            self.assertEqual(out[k], full[k])
        # Nothing is opened: the listing carries no per-dataset detail.
        self.assertTrue(all(set(d) == {"id", "type", "folder"} for d in out["datasets"]))

    def test_rows_equal_status_rows_in_request_order(self):
        full = {r["id"]: r for r in self.dm.status()["datasets"]}
        asked = ["2d/photo", "3d/alpha", "3d/Beta"]
        out = self.dm.scan_rows(asked)
        self.assertEqual(out["rest"], [])
        self.assertEqual([r["id"] for r in out["rows"]], asked)
        for r in out["rows"]:
            self.assertEqual(strip(r), strip(full[r["id"]]))
        # The comma-separated form of the query string reads the same.
        self.assertEqual(strip(self.dm.scan_rows(",".join(asked))), strip(out))

    def test_gone_and_malformed_ids(self):
        out = self.dm.scan_rows(["3d/alpha", "3d/vanished", "../etc", "nonsense", "3d/.hidden", "3d/alpha ", " 3d/alpha"])
        self.assertEqual([r["id"] for r in out["rows"]],
                         ["3d/alpha", "3d/vanished", "../etc", "nonsense", "3d/.hidden", "3d/alpha ", " 3d/alpha"])
        self.assertNotIn("gone", out["rows"][0])
        # Ids are looked up as written (nothing is trimmed, the same on both backends).
        self.assertTrue(all(r == {"id": r["id"], "gone": True} for r in out["rows"][1:]))

    def test_a_folder_leading_outside_the_data_folder_stays_a_row(self):
        """status listed such a folder with its problem; scan_rows must not turn it into `gone`."""
        if link_outside(self.tmp) is None:
            self.skipTest("cannot create a symlink or junction here")
        row = self.dm.scan_rows(["3d/linked"])["rows"][0]
        self.assertEqual((row["id"], row.get("problem"), row.get("gone")), ("3d/linked", "bad_dataset", None))
        self.assertEqual(row["pending"], [])
        status_row = next(r for r in self.dm.status()["datasets"] if r["id"] == "3d/linked")
        self.assertEqual(status_row.get("problem"), "bad_dataset")

    def test_request_size_limits(self):
        for bad in ([], "", ",,", None, 7, ["3d/alpha"] * (self.dm.SCAN_ROWS_MAX + 1)):
            with self.assertRaises(self.dm.MigrationError) as cm:
                self.dm.scan_rows(bad)
            self.assertEqual(cm.exception.code, "bad_dataset")
        self.assertEqual(len(self.dm.scan_rows(["3d/alpha"] * self.dm.SCAN_ROWS_MAX)["rows"]), self.dm.SCAN_ROWS_MAX)

    def test_a_spent_budget_hands_the_rest_back(self):
        self.dm.SCAN_BUDGET_S = -1.0       # already spent after the first row
        out = self.dm.scan_rows(IDS)
        self.assertEqual([r["id"] for r in out["rows"]], IDS[:1])
        self.assertEqual(out["rest"], IDS[1:])
        # Asking again for the rest finishes the job: every id lands in exactly one answer.
        seen = [r["id"] for r in out["rows"]]
        ids = out["rest"]
        while ids:
            out = self.dm.scan_rows(ids)
            seen += [r["id"] for r in out["rows"]]
            ids = out["rest"]
        self.assertEqual(seen, IDS)

    def test_handle_routes_both_actions(self):
        st, lst = self.dm.handle("scan_list", {}, {})
        self.assertEqual((st, lst["ok"]), (200, True))
        st, rows = self.dm.handle("scan_rows", {"datasets": "3d/alpha,2d/photo"}, {})
        self.assertEqual((st, [r["id"] for r in rows["rows"]]), (200, ["3d/alpha", "2d/photo"]))
        st, err = self.dm.handle("scan_rows", {}, {})
        self.assertEqual((st, err["error"]), (400, "bad_dataset"))
        self.assertEqual(self.dm.READ_ACTIONS, ("status", "scan_list", "scan_rows"))


@unittest.skipIf(base.PHP is None, "php with GD/WebP not found")
class PhpTwin(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen-scan-php-"))
        self.tree = base.Tree(self.tmp)
        make_root(self.tmp)

    def tearDown(self):
        self.tree.py().configure(ROOT)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_list_equals_the_python_listing(self):
        st, php = self.tree.php_handle("scan_list")
        self.assertEqual(st, 200, php)
        py = self.tree.py().scan_list()
        self.assertEqual(php["datasets"], py["datasets"])
        self.assertEqual([d["id"] for d in php["datasets"]], ["3d/alpha", "3d/Beta", "3d/gamma-nobricks", "2d/photo"])
        self.assertEqual(php["latest"], py["latest"])
        self.assertEqual([m["id"] for m in php["migrations"]], [m["id"] for m in py["migrations"]])
        self.assertTrue(php["server"]["available"])

    def test_rows_equal_the_python_rows(self):
        asked = ["2d/photo", "3d/alpha", "3d/Beta", "3d/gamma-nobricks"]
        st, php = self.tree.php_handle("scan_rows", params={"datasets": ",".join(asked)})
        self.assertEqual(st, 200, php)
        self.assertEqual(php["rest"], [])
        self.assertEqual([r["id"] for r in php["rows"]], asked)
        py = self.tree.py().scan_rows(asked)
        self.assertEqual(strip(php["rows"]), strip(py["rows"]))
        # ... and equal the rows of a full status.
        st, full = self.tree.php_handle("status")
        by_id = {r["id"]: r for r in full["datasets"]}
        for r in php["rows"]:
            self.assertEqual(strip(r), strip(by_id[r["id"]]))

    def test_gone_malformed_and_size_limits(self):
        st, out = self.tree.php_handle("scan_rows", params={"datasets": "3d/alpha,3d/vanished,../etc,nonsense"})
        self.assertEqual(st, 200, out)
        self.assertEqual([r["id"] for r in out["rows"]], ["3d/alpha", "3d/vanished", "../etc", "nonsense"])
        self.assertTrue(all(r == {"id": r["id"], "gone": True} for r in out["rows"][1:]))
        # Ids are looked up as written, like Python: trailing / leading blanks are not trimmed.
        st, out = self.tree.php_handle("scan_rows", params={"datasets": "3d/alpha,3d/alpha ,\x0c3d/alpha"})
        self.assertEqual(st, 200, out)
        self.assertEqual([r.get("gone") for r in out["rows"]], [None, True, True])
        for datasets in ("", ",,", ",".join(["3d/alpha"] * 17)):
            st, err = self.tree.php_handle("scan_rows", params={"datasets": datasets})
            self.assertEqual((st, err.get("error")), (400, "bad_dataset"), datasets)
        st, err = self.tree.php_handle("scan_rows")
        self.assertEqual((st, err.get("error")), (400, "bad_dataset"))
        st, ok = self.tree.php_handle("scan_rows", params={"datasets": ",".join(["3d/alpha"] * 16)})
        self.assertEqual((st, len(ok["rows"])), (200, 16))

    def test_a_folder_leading_outside_the_data_folder_stays_a_row(self):
        if link_outside(self.tmp) is None:
            self.skipTest("cannot create a symlink or junction here")
        st, out = self.tree.php_handle("scan_rows", params={"datasets": "3d/linked"})
        self.assertEqual(st, 200, out)
        row = out["rows"][0]
        self.assertEqual((row["id"], row.get("problem"), row.get("gone")), ("3d/linked", "bad_dataset", None))
        py = self.tree.py().scan_rows(["3d/linked"])["rows"][0]
        self.assertEqual(strip(row), strip(py))

    def test_a_spent_budget_hands_the_rest_back(self):
        out = self.tree.php([{"op": "handle", "action": "scan_rows", "params": {"datasets": ",".join(IDS)}}],
                            extra={"scanBudget": -1.0})[0]
        st, payload = out
        self.assertEqual(st, 200, payload)
        self.assertEqual([r["id"] for r in payload["rows"]], IDS[:1])
        self.assertEqual(payload["rest"], IDS[1:])


class HttpRoute(unittest.TestCase):
    """The two actions on the Python server's route: GET and admin session only."""

    @classmethod
    def setUpClass(cls):
        import dev_server
        from http.server import ThreadingHTTPServer
        cls.ds_mod = dev_server
        cls.tmp = Path(tempfile.mkdtemp(prefix="lumen-scan-http-"))
        (cls.tmp / "api").mkdir()
        (cls.tmp / "changelog").mkdir()
        (cls.tmp / "changelog" / "changelog_1.58.0.md").write_text("x", encoding="utf-8")
        for t in ("3d", "2d", "live"):
            (cls.tmp / "DATA_WEB" / t).mkdir(parents=True)
        for name in ("one", "two"):
            (cls.tmp / "DATA_WEB" / "3d" / name).mkdir()
            (cls.tmp / "DATA_WEB" / "3d" / name / "metadata.json").write_text(json.dumps({"name": name.upper()}), encoding="utf-8")
        cls._saved = {k: getattr(dev_server, k) for k in ("ROOT", "DATA_WEB", "CRED_FILE", "UPLOADS_DIR", "CHANGELOG_DIR")}
        dev_server.ROOT = cls.tmp
        dev_server.DATA_WEB = cls.tmp / "DATA_WEB"
        dev_server.CRED_FILE = cls.tmp / "api" / "admin_credential.json"
        dev_server.UPLOADS_DIR = cls.tmp / "uploads"
        dev_server.CHANGELOG_DIR = cls.tmp / "changelog"
        import upload_staging
        upload_staging.configure(cls.tmp)
        dev_server._write_credential_force("admin", "test-password-1234")
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), dev_server.AdminHandler)
        cls.port = cls.httpd.server_address[1]
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        for k, v in cls._saved.items():
            setattr(cls.ds_mod, k, v)
        import upload_staging
        upload_staging.configure(ROOT)
        dm.configure(ROOT)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def req(self, method, path, body=None, cookie=None, csrf=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=60)
        h = {}
        if cookie:
            h["Cookie"] = cookie
        if csrf:
            h["X-CSRF-Token"] = csrf
        payload = json.dumps(body).encode() if body is not None else None
        if body is not None:
            h["Content-Type"] = "application/json"
        conn.request(method, path, body=payload, headers=h)
        res = conn.getresponse()
        data = res.read()
        conn.close()
        try:
            return res.status, json.loads(data.decode() or "{}"), dict(res.getheaders())
        except Exception:
            return res.status, {"_raw": data[:200]}, dict(res.getheaders())

    def test_scan_over_http(self):
        route = "/api/migrations.php"
        for action in ("scan_list", "scan_rows&datasets=3d/one"):
            self.assertEqual(self.req("GET", f"{route}?action={action}")[0], 401, action)
        st, data, hdrs = self.req("POST", "/api/auth.php?action=login", {"username": "admin", "password": "test-password-1234"})
        self.assertEqual(st, 200)
        cookie, csrf = hdrs["Set-Cookie"].split(";")[0], data["csrf"]
        st, lst, hdrs = self.req("GET", f"{route}?action=scan_list", cookie=cookie)
        self.assertEqual(st, 200, lst)
        self.assertEqual([d["id"] for d in lst["datasets"]], ["3d/one", "3d/two"])
        self.assertIn("no-store", hdrs.get("Cache-Control", ""))
        st, rows, _ = self.req("GET", f"{route}?action=scan_rows&datasets=3d/two,3d/one,3d/nope", cookie=cookie)
        self.assertEqual(st, 200, rows)
        self.assertEqual([r["id"] for r in rows["rows"]], ["3d/two", "3d/one", "3d/nope"])
        self.assertEqual(rows["rows"][0]["name"], "TWO")
        self.assertEqual(rows["rows"][2], {"id": "3d/nope", "gone": True})
        self.assertEqual(rows["rest"], [])
        st, err, _ = self.req("GET", f"{route}?action=scan_rows", cookie=cookie)
        self.assertEqual((st, err.get("error")), (400, "bad_dataset"))
        # Reads only: a POST to a scan action is refused, CSRF or not.
        self.assertEqual(self.req("POST", f"{route}?action=scan_list", {}, cookie=cookie, csrf=csrf)[0], 400)


if __name__ == "__main__":
    unittest.main(verbosity=2)
