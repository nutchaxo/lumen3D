"""Plugin changelogs and the custom-plugin upload (Python server + build tools).

A plugin is versioned on its own and says what each version changed in its
CHANGELOG.md. This covers the parser (shared vector with the PHP twin), the
digest the publisher puts in the signed catalog entry, the notes an operator
reads before an update, the publisher's refusal of an undescribed version, and the
upload of a custom plugin from the admin panel — through the unit and through the
real HTTP handler (session, CSRF, raw body, size limit).

Run: python tests/test_plugin_changelog.py
"""
import http.client
import io
import json
import os
import shutil
import sys
import tempfile
import threading
import unittest
import zipfile
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import dev_server as ds  # noqa: E402
import tools.build_plugin_release as bpr  # noqa: E402

VECTOR = json.loads((ROOT / "tests" / "plugin-changelog-vector.json").read_text(encoding="utf-8"))
PASSWORD = "test-password-1234"


def make_zip(files: dict) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)
    return buf.getvalue()


def plugin_files(pid="my-plugin", placement="tools", version="1.0.0", **extra):
    meta = {"id": pid, "name": "My plugin", "version": version, "placement": placement, **extra}
    return {"plugin.json": json.dumps(meta), "index.js": "/* plugin */"}


class ParserTests(unittest.TestCase):
    def test_vector(self):
        for case in VECTOR["parse"]:
            with self.subTest(case["name"]):
                self.assertEqual(ds._parse_plugin_changelog(case["text"]), case["expect"])

    def test_not_text(self):
        self.assertEqual(ds._parse_plugin_changelog(None), [])
        self.assertEqual(ds._parse_plugin_changelog(12), [])

    def test_notes_for_vector(self):
        for case in VECTOR["notesFor"]:
            with self.subTest(case["name"]):
                got = ds._plugin_notes_for(case["changelog"], case["installedVersion"], case["installed"])
                self.assertEqual([i["version"] for i in got], case["expect"])

    def test_history_is_the_whole_digest_whatever_is_installed(self):
        cl = [{"version": "1.0.0", "notes": "a"}, {"version": "1.2.0", "notes": "c"}, {"version": "1.1.0", "notes": "b"}]
        for installed, cur in ((True, "1.2.0"), (True, None), (False, None)):
            got = ds._plugin_notes_for(cl, cur, installed, history=True)
            self.assertEqual([i["version"] for i in got], ["1.2.0", "1.1.0", "1.0.0"], (installed, cur))
        self.assertEqual(ds._plugin_notes_for(cl, "1.2.0", True), [], "an up-to-date plugin has nothing to update to")
        self.assertEqual(ds._plugin_notes_for([{"version": "9" * 500, "notes": "n" * 100000}], None, False, history=True)[0]["version"][:1], "9")

    def test_clip_cuts_at_a_line_end(self):
        line = "- **Entry**: " + "x" * 90
        text = "\n".join([line] * 200)
        clipped = ds._plugin_notes_clip(text)
        self.assertLessEqual(len(clipped), ds.PLUGIN_NOTES_MAX_CHARS + 3)
        self.assertTrue(clipped.endswith("\n\n…"))
        self.assertTrue(all(l == line for l in clipped[:-3].rstrip().split("\n")), "an entry was torn")
        self.assertEqual(ds._plugin_notes_clip("short"), "short")

    def test_digest_keeps_ten_newest_with_notes(self):
        text = "\n".join(f"## 1.{i}.0\n- **v{i}**: change" for i in range(15)) + "\n## 0.1.0\n\n"
        d = ds._plugin_changelog_digest(text)
        self.assertEqual(len(d), ds.PLUGIN_NOTES_MAX_VERSIONS)
        self.assertEqual(d[0]["version"], "1.14.0")
        self.assertEqual(d[-1]["version"], "1.5.0")
        self.assertNotIn("0.1.0", [e["version"] for e in d])   # an empty section says nothing

    def test_notes_never_carry_more_than_short_strings(self):
        huge = [{"version": "9" * 500, "notes": "n" * 100000}]
        got = ds._plugin_notes_for(huge, None, False)
        self.assertLessEqual(len(got[0]["version"]), 40)
        self.assertLessEqual(len(got[0]["notes"]), ds.PLUGIN_NOTES_MAX_CHARS + 16)


class CatalogListingTests(unittest.TestCase):
    """The card an operator reads before an update carries what the update brings."""

    def test_cards_carry_the_notes_of_the_versions_above_the_installed_one(self):
        entry = {"id": "p", "placement": "tools", "latestVersion": "1.2.0", "platformCompat": ">=1.0.0",
                 "changelog": [{"version": "1.2.0", "notes": "c"}, {"version": "1.1.0", "notes": "b"},
                               {"version": "1.0.0", "notes": "a"}]}
        other = {"id": "q", "placement": "tools", "latestVersion": "1.0.0", "platformCompat": ">=1.0.0",
                 "changelog": [{"version": "1.0.0", "notes": "first"}]}
        saved = (ds._fetch_marketplace_catalog, ds._list_plugins, ds._MARKETPLACE_CATALOG_URL)
        ds._MKT_CATALOG_CACHE.clear()
        ds._fetch_marketplace_catalog = lambda: [entry, other]
        ds._list_plugins = lambda: [{"path": "tools/p", "version": "1.0.0"}]
        ds._MARKETPLACE_CATALOG_URL = "https://example.invalid/catalog.json"
        try:
            cards = {c["id"]: c for c in ds._marketplace_list()["plugins"]}
        finally:
            ds._fetch_marketplace_catalog, ds._list_plugins, ds._MARKETPLACE_CATALOG_URL = saved
            ds._MKT_CATALOG_CACHE.clear()
        self.assertTrue(cards["p"]["updateAvailable"])
        self.assertEqual([n["version"] for n in cards["p"]["notes"]], ["1.2.0", "1.1.0"])
        self.assertEqual([n["version"] for n in cards["q"]["notes"]], ["1.0.0"], "not installed: the latest only")
        self.assertNotIn("changelog", cards["p"], "the card carries `notes`, not the raw entry field")


URL_CASES = [   # shared with tests/test_marketplace_sources_php.php: both backends answer alike
    ("https://93.184.216.34/catalog.json", None),
    ("http://93.184.216.34/catalog.json", "https_required"),
    ("ftp://example.com/c.json", "https_required"),
    ("file:///etc/passwd", "https_required"),
    ("https://127.0.0.1/c.json", "private_address"),
    ("https://localhost/c.json", "private_address"),
    ("https://[::1]/c.json", "private_address"),
    ("https://[::ffff:127.0.0.1]/c.json", "private_address"),
    ("https://10.1.2.3/c.json", "private_address"),
    ("https://172.16.0.9/c.json", "private_address"),
    ("https://192.168.1.1/c.json", "private_address"),
    ("https://169.254.169.254/latest/meta-data", "private_address"),
    ("https://user:pw@93.184.216.34/c.json", "bad_url"),
    ("https://93.184.216.34/c json", "bad_url"),
    ("", "bad_url"),
    ("https://", "bad_url"),
]


class SourceUrlTests(unittest.TestCase):
    def test_addresses_a_third_party_catalog_may_use(self):
        saved = ds._MKT_ALLOW_PRIVATE
        ds._MKT_ALLOW_PRIVATE = False
        try:
            for url, want in URL_CASES:
                with self.subTest(url):
                    self.assertEqual(ds._mkt_url_problem(url), want)
        finally:
            ds._MKT_ALLOW_PRIVATE = saved

    def test_the_lan_switch_lifts_both_rules(self):
        saved = ds._MKT_ALLOW_PRIVATE
        ds._MKT_ALLOW_PRIVATE = True
        try:
            self.assertIsNone(ds._mkt_url_problem("http://192.168.1.5/catalog.json"))
            self.assertEqual(ds._mkt_url_problem("ftp://192.168.1.5/c"), "https_required")
        finally:
            ds._MKT_ALLOW_PRIVATE = saved

    def test_redirects_are_not_followed(self):
        class H(__import__("http.server").server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                self.send_response(302)
                self.send_header("Location", "http://127.0.0.1:1/")
                self.send_header("Content-Length", "0")
                self.end_headers()
        httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        saved = ds._MKT_ALLOW_PRIVATE
        ds._MKT_ALLOW_PRIVATE = True
        try:
            with self.assertRaises(ds.MktSourceError) as r:
                ds._mkt_fetch(f"http://127.0.0.1:{httpd.server_address[1]}/c.json", 100)
            self.assertEqual((r.exception.code, r.exception.detail), ("http_error", "302"))
        finally:
            ds._MKT_ALLOW_PRIVATE = saved
            httpd.shutdown()
            httpd.server_close()


class ChangelogProblemTests(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def test_missing_file(self):
        self.assertIn("is missing", bpr.changelog_problem(self.dir, "1.0.0"))

    def test_version_without_a_section(self):
        (self.dir / "CHANGELOG.md").write_text("## 0.9.0\n- **x**: y\n", encoding="utf-8")
        self.assertIn("no '## 1.0.0' section", bpr.changelog_problem(self.dir, "1.0.0"))

    def test_empty_section(self):
        (self.dir / "CHANGELOG.md").write_text("## 1.0.0\n\n## 0.9.0\n- **x**: y\n", encoding="utf-8")
        self.assertIn("is empty", bpr.changelog_problem(self.dir, "1.0.0"))

    def test_described_version_passes(self):
        (self.dir / "CHANGELOG.md").write_text("## 1.0.0\n- **x**: y\n", encoding="utf-8")
        self.assertIsNone(bpr.changelog_problem(self.dir, "1.0.0"))

    PNG = (b"\x89PNG\r\n\x1a\n" + b"0" * 64)

    def _images_plugin(self, images, files=None):
        plugin = self.dir / "ip"
        shutil.rmtree(plugin, ignore_errors=True)
        plugin.mkdir()
        meta = {**json.loads(plugin_files()["plugin.json"]), "images": images}
        (plugin / "plugin.json").write_text(json.dumps(meta), encoding="utf-8")
        for rel, data in (files or {}).items():
            (plugin / rel).parent.mkdir(parents=True, exist_ok=True)
            (plugin / rel).write_bytes(data)
        return plugin, meta

    def test_images_rules(self):
        ok, meta = self._images_plugin(["cover.png", "assets/two.webp"],
                                       {"cover.png": self.PNG, "assets/two.webp": b"RIFF\0\0\0\0WEBPVP8 "})
        self.assertIsNone(bpr.images_problem(meta, ok))
        cases = {
            "svg": (["a.svg"], {"a.svg": b"<svg/>"}),
            "traversal": (["../a.png"], {}),
            "absolute": (["/a.png"], {}),
            "missing": (["a.png"], {}),
            "not really a png": (["a.png"], {"a.png": b"<html>"}),
            "too big": (["a.png"], {"a.png": self.PNG + b"0" * (512 * 1024)}),
            "too many": ([f"{i}.png" for i in range(13)], {f"{i}.png": self.PNG for i in range(13)}),
            "not a list": ("a.png", {"a.png": self.PNG}),
        }
        for name, (images, files) in cases.items():
            with self.subTest(name):
                plugin, meta = self._images_plugin(images, files)
                self.assertIsNotNone(bpr.images_problem(meta, plugin))

    def test_build_returns_the_pictures_in_order(self):
        plugin, meta = self._images_plugin(["cover.png", "two.jpg"], {"cover.png": self.PNG, "two.jpg": b"\xff\xd8\xff0"})
        (plugin / "CHANGELOG.md").write_text("## 1.0.0\n- **x**: y\n", encoding="utf-8")
        for name, data in plugin_files().items():
            if name != "plugin.json":
                (plugin / name).write_text(data, encoding="utf-8")
        info = bpr.build(plugin, self.dir / "out2", None)
        self.assertEqual([(e, d) for e, d, _, _c in info["images"]], [("png", self.PNG), ("jpg", b"\xff\xd8\xff0")])

    def test_build_carries_the_digest_and_the_file(self):
        plugin = self.dir / "p"
        plugin.mkdir()
        for name, data in plugin_files().items():
            (plugin / name).write_text(data, encoding="utf-8")
        (plugin / "CHANGELOG.md").write_text("## 1.0.0\n- **First**: it works\n", encoding="utf-8")
        info = bpr.build(plugin, self.dir / "out", None)
        self.assertEqual(info["changelog"], [{"version": "1.0.0", "date": None, "notes": "- **First**: it works"}])
        self.assertEqual(info["images"], [])
        with zipfile.ZipFile(self.dir / "out" / info["zip"]) as z:
            self.assertIn("CHANGELOG.md", z.namelist())


class InstalledChangelogTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self._modules = ds.MODULES_DIR
        ds.MODULES_DIR = self.tmp
        folder = self.tmp / "tools" / "p"
        folder.mkdir(parents=True)
        (folder / "plugin.json").write_text('{"id":"p"}', encoding="utf-8")

    def tearDown(self):
        ds.MODULES_DIR = self._modules
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_reads_the_plugin_file(self):
        (self.tmp / "tools" / "p" / "CHANGELOG.md").write_text("## 1.1.0\nnew\n## 1.0.0\nold\n", encoding="utf-8")
        st, pl = ds._plugin_changelog("tools/p")
        self.assertEqual(st, 200)
        self.assertEqual([v["version"] for v in pl["versions"]], ["1.1.0", "1.0.0"])

    def test_no_file_is_an_empty_list(self):
        self.assertEqual(ds._plugin_changelog("tools/p"), (200, {"path": "tools/p", "versions": []}))

    def test_refusals(self):
        self.assertEqual(ds._plugin_changelog("../x")[0], 400)
        self.assertEqual(ds._plugin_changelog("tools/absent")[0], 404)


class UploadUnitTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self._saved = (ds.MODULES_DIR, ds._stale_code_problem, ds.PLUGIN_SOURCES_FILE)
        ds.MODULES_DIR = self.tmp / "modules"
        ds.PLUGIN_SOURCES_FILE = self.tmp / "plugin-sources.json"
        ds._stale_code_problem = lambda: None

    def tearDown(self):
        ds.MODULES_DIR, ds._stale_code_problem, ds.PLUGIN_SOURCES_FILE = self._saved
        shutil.rmtree(self.tmp, ignore_errors=True)

    def leftovers(self):
        return [p.name for p in ds.MODULES_DIR.iterdir() if p.name.startswith(".upl-")] if ds.MODULES_DIR.exists() else []

    def test_lands_untrusted_and_unapproved(self):
        ok, st, pl = ds._upload_plugin(make_zip(plugin_files()), False)
        self.assertTrue(ok, pl)
        self.assertEqual((pl["path"], pl["version"], pl["tier"]), ("tools/my-plugin", "1.0.0", "untrusted"))
        self.assertTrue((ds.MODULES_DIR / "tools" / "my-plugin" / "index.js").is_file())
        self.assertNotIn("tools/my-plugin", [a.get("path") for a in ds._load_trust_store()])
        self.assertEqual(self.leftovers(), [])

    def test_existing_plugin_needs_replace(self):
        ds._upload_plugin(make_zip(plugin_files(version="1.0.0")), False)
        ok, st, pl = ds._upload_plugin(make_zip(plugin_files(version="1.1.0")), False)
        self.assertEqual((ok, st, pl["error"]), (False, 409, "already_installed"))
        self.assertEqual((pl["installedVersion"], pl["version"]), ("1.0.0", "1.1.0"))
        self.assertEqual(self.leftovers(), [])
        ok, st, pl = ds._upload_plugin(make_zip(plugin_files(version="1.1.0")), True)
        self.assertTrue(ok, pl)
        self.assertEqual((pl["replaced"], pl["previousVersion"], pl["version"]), (True, "1.0.0", "1.1.0"))
        meta = json.loads((ds.MODULES_DIR / "tools" / "my-plugin" / "plugin.json").read_text(encoding="utf-8"))
        self.assertEqual(meta["version"], "1.1.0")
        self.assertEqual(self.leftovers(), [])

    def test_refused_packages_leave_nothing_behind(self):
        evil = make_zip({**plugin_files(), "../escape.js": "x"})
        script = make_zip({**plugin_files(), "run.php": "<?php"})
        dot = make_zip({**plugin_files(), ".htaccess": "x"})
        cases = {
            "garbage": (b"not a zip at all", 400, "not_a_zip"),
            "truncated": (b"PK\x03\x04" + b"\x00" * 20, 400, "not_a_zip"),
            "traversal": (evil, 422, "bad_package"),
            "server script": (script, 422, "bad_package"),
            "dotfile": (dot, 422, "bad_package"),
            "no plugin.json": (make_zip({"index.js": "x"}), 422, "bad_package"),
            "bad id": (make_zip(plugin_files(pid="../x")), 422, "bad_package"),
            "no placement": (make_zip({"plugin.json": json.dumps({"id": "a", "version": "1.0.0"})}), 422, "unsupported_placement"),
            "unknown placement": (make_zip(plugin_files(placement="widgets")), 422, "unsupported_placement"),
            "bad version": (make_zip(plugin_files(version="1..0")), 422, "bad_package"),
        }
        for name, (data, status, code) in cases.items():
            with self.subTest(name):
                ok, st, pl = ds._upload_plugin(data, False)
                self.assertEqual((ok, st, pl["error"]), (False, status, code), pl)
                self.assertEqual(self.leftovers(), [])
        self.assertFalse((ds.MODULES_DIR.parent / "escape.js").exists())
        self.assertEqual(list((ds.MODULES_DIR).glob("*/*")) if ds.MODULES_DIR.exists() else [], [])

    def test_size_and_busy(self):
        ok, st, pl = ds._upload_plugin(b"PK\x03\x04" + b"0" * (ds._MARKETPLACE_MAX_ZIP + 1), False)
        self.assertEqual((st, pl["error"]), (413, "too_large"))
        with ds._PLUGIN_OP_LOCK:
            ok, st, pl = ds._upload_plugin(make_zip(plugin_files()), False)
        self.assertEqual((st, pl["error"]), (409, "plugin_busy"))

    def test_a_replaced_plugin_is_put_back_when_the_move_fails(self):
        ds._upload_plugin(make_zip(plugin_files(version="1.0.0")), False)
        real = ds._rename_retry
        calls = []

        def flaky(src, dst, *a, **k):
            calls.append(Path(dst).name)
            if Path(dst).name == "my-plugin" and len(calls) == 2:   # the move of the new copy
                raise OSError("disk says no")
            return real(src, dst, *a, **k)

        ds._rename_retry = flaky
        try:
            ok, st, pl = ds._upload_plugin(make_zip(plugin_files(version="2.0.0")), True)
        finally:
            ds._rename_retry = real
        self.assertEqual((ok, st), (False, 500))
        meta = json.loads((ds.MODULES_DIR / "tools" / "my-plugin" / "plugin.json").read_text(encoding="utf-8"))
        self.assertEqual(meta["version"], "1.0.0", "the working copy must be back")
        self.assertEqual(self.leftovers(), [])


class UploadHttpTests(unittest.TestCase):
    """The real handler: session + CSRF before the body, raw zip, size ceiling."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="lumen-plug-"))
        (cls.tmp / "api").mkdir()
        (cls.tmp / "changelog").mkdir()
        (cls.tmp / "changelog" / "changelog_1.97.0.md").write_text("x", encoding="utf-8")
        cls._saved = {k: getattr(ds, k) for k in ("ROOT", "CRED_FILE", "CHANGELOG_DIR", "MODULES_DIR", "_stale_code_problem", "PLUGIN_SOURCES_FILE")}
        ds.PLUGIN_SOURCES_FILE = cls.tmp / "api" / "plugin-sources.json"
        ds.ROOT = cls.tmp
        ds.CRED_FILE = cls.tmp / "api" / "admin_credential.json"
        ds.CHANGELOG_DIR = cls.tmp / "changelog"
        ds.MODULES_DIR = cls.tmp / "js" / "modules"
        ds._stale_code_problem = lambda: None
        ds._write_credential_force("admin", PASSWORD)
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), ds.AdminHandler)
        cls.port = cls.httpd.server_address[1]
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        for k, v in cls._saved.items():
            setattr(ds, k, v)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def setUp(self):
        self.cookie = self.csrf = None
        shutil.rmtree(ds.MODULES_DIR, ignore_errors=True)

    def call(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        h = dict(headers or {})
        if self.cookie:
            h["Cookie"] = self.cookie
        if self.csrf:
            h["X-CSRF-Token"] = self.csrf
        try:
            conn.request(method, path, body=body, headers=h)
            res = conn.getresponse()
            data = res.read()
            try:
                return res.status, dict(res.getheaders()), json.loads(data.decode() or "{}")
            except ValueError:
                return res.status, dict(res.getheaders()), {"_raw": data[:200]}
        finally:
            conn.close()

    def login(self):
        st, hdrs, data = self.call("POST", "/api/auth.php?action=login",
                                   json.dumps({"username": "admin", "password": PASSWORD}).encode(),
                                   {"Content-Type": "application/json"})
        self.assertEqual(st, 200, data)
        self.cookie = hdrs.get("Set-Cookie", "").split(";")[0]
        self.csrf = data["csrf"]

    ZIP = {"Content-Type": "application/zip"}

    def test_anonymous_and_csrf_are_refused_before_the_body(self):
        st, _, pl = self.call("POST", "/api/admin.php?action=upload_plugin", make_zip(plugin_files()), self.ZIP)
        self.assertEqual(st, 401)
        self.login()
        self.csrf = "wrong"
        st, _, pl = self.call("POST", "/api/admin.php?action=upload_plugin", make_zip(plugin_files()), self.ZIP)
        self.assertEqual(st, 403)
        self.assertFalse((ds.MODULES_DIR / "tools" / "my-plugin").exists())

    def test_upload_then_list_then_changelog(self):
        self.login()
        files = {**plugin_files(), "CHANGELOG.md": "## 1.0.0\n- **First**: it works\n"}
        st, _, pl = self.call("POST", "/api/admin.php?action=upload_plugin", make_zip(files), self.ZIP)
        self.assertEqual((st, pl.get("tier")), (200, "untrusted"), pl)
        st, _, pl = self.call("GET", "/api/admin.php?action=plugins")
        mine = [p for p in pl["plugins"] if p["path"] == "tools/my-plugin"]
        self.assertEqual(len(mine), 1)
        self.assertEqual(mine[0]["trust"]["tier"], "untrusted")
        st, _, pl = self.call("GET", "/api/admin.php?action=plugin_changelog&path=tools/my-plugin")
        self.assertEqual((st, pl["versions"][0]["version"]), (200, "1.0.0"))
        # a second send needs the explicit replace
        st, _, pl = self.call("POST", "/api/admin.php?action=upload_plugin", make_zip(files), self.ZIP)
        self.assertEqual((st, pl["error"]), (409, "already_installed"))
        st, _, pl = self.call("POST", "/api/admin.php?action=upload_plugin&replace=1", make_zip(files), self.ZIP)
        self.assertEqual((st, pl["ok"], pl["replaced"]), (200, True, True))

    def test_oversized_and_empty_bodies(self):
        self.login()
        # Only the announced length is sent: the server answers before reading, closes the
        # connection, and a client still pushing megabytes would race that close.
        st, _, pl = self.call("POST", "/api/admin.php?action=upload_plugin", b"PK\x03\x04",
                              {**self.ZIP, "Content-Length": str(ds._MARKETPLACE_MAX_ZIP + 10)})
        self.assertEqual((st, pl["error"]), (413, "body_too_large"))
        st, _, pl = self.call("POST", "/api/admin.php?action=upload_plugin", b"", self.ZIP)
        self.assertEqual((st, pl["error"]), (400, "empty_body"))

    def test_other_admin_posts_keep_their_one_mebibyte_ceiling(self):
        self.login()
        st, _, pl = self.call("POST", "/api/admin.php?action=set_plugin", b"{}",
                              {"Content-Type": "application/json", "Content-Length": str(1024 * 1024 + 10)})
        self.assertEqual(st, 413)


if __name__ == "__main__":
    unittest.main()
