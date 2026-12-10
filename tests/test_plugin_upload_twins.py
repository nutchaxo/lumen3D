"""Custom plugin upload and plugin changelogs, answered alike by both backends.

The same requests go to dev_server.py and to a throwaway copy of the PHP tree under
`php -S router.php`:

* `upload_plugin` takes the zip as the RAW body; an anonymous peer or a write without
  its CSRF token is refused before the body is read;
* the plugin lands untrusted (the Plugins tab lists it as such, nothing is approved);
* a plugin that already exists needs `replace=1`; a refused package changes nothing;
* a body that is not a zip, an empty one and an oversized one are refused;
* `plugin_changelog` reads the CHANGELOG.md of an installed plugin;
* every other admin POST keeps its own limit.

The PHP half needs ext-zip (`SKIP` without it).

Run: python tests/test_plugin_upload_twins.py
"""
import http.client
import io
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import zipfile
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import dev_server  # noqa: E402

PASSWORD = "test-password-1234"
ZIP = {"Content-Type": "application/zip"}


def _find_php():
    for cand in ("php", r"C:\php-portable\php.exe"):
        p = shutil.which(cand) or (cand if os.path.isfile(cand) else None)
        if p:
            return p
    return None


PHP = _find_php()


def _php_flags():
    """Flags that make PHP load ext-zip when it ships one without enabling it; None when it cannot."""
    if not PHP:
        return None
    def has_zip(flags):
        r = subprocess.run([PHP, *flags, "-m"], capture_output=True, text=True)
        return "zip" in r.stdout.lower().split()
    if has_zip([]):
        return []
    ext = Path(PHP).parent / "ext"
    flags = ["-d", f"extension_dir={ext}", "-d", "extension=zip"]
    return flags if (ext / "php_zip.dll").exists() and has_zip(flags) else None


def _free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def make_zip(files: dict) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)
    return buf.getvalue()


def plugin_files(pid="my-plugin", version="1.0.0", placement="tools", changelog=None):
    files = {"plugin.json": json.dumps({"id": pid, "name": "My plugin", "version": version, "placement": placement}),
             "index.js": "/* plugin */"}
    if changelog:
        files["CHANGELOG.md"] = changelog
    return files


def _seed(tree: Path):
    (tree / "changelog").mkdir(exist_ok=True)
    version = dev_server._max_version(ROOT / "changelog")
    (tree / "changelog" / f"changelog_{version}.md").write_text("x", encoding="utf-8")


class TwinCases:
    tree: Path

    def call(self, method, path, raw=None, auth=True, csrf=True, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)
        h = dict(headers or {})
        if auth and self.cookie:
            h["Cookie"] = self.cookie
        if auth and csrf and self.csrf:
            h["X-CSRF-Token"] = self.csrf
        try:
            conn.request(method, path, body=raw, headers=h)
            res = conn.getresponse()
            data = res.read()
            try:
                parsed = json.loads(data.decode("utf-8") or "null")
            except ValueError:
                parsed = None
            return res.status, parsed, res.getheaders()
        finally:
            conn.close()

    def login(self):
        st, data, hdrs = self.call("POST", "/api/auth.php?action=login",
                                   json.dumps({"username": "admin", "password": PASSWORD}).encode(),
                                   auth=False, headers={"Content-Type": "application/json"})
        self.assertEqual(st, 200, data)
        jar = {}
        for k, v in hdrs:
            if k.lower() == "set-cookie":
                name, _, val = v.split(";")[0].partition("=")
                jar[name.strip()] = val
        self.cookie = "; ".join(f"{k}={v}" for k, v in jar.items() if v and v != "deleted")
        self.csrf = data["csrf"]

    def plugin_dir(self, pid="my-plugin"):
        return self.tree / "js" / "modules" / "tools" / pid

    def upload(self, files, replace=False):
        return self.call("POST", "/api/admin.php?action=upload_plugin" + ("&replace=1" if replace else ""),
                         make_zip(files), headers=ZIP)

    def test_refused_before_the_body_is_trusted(self):
        st, _, _ = self.call("POST", "/api/admin.php?action=upload_plugin", make_zip(plugin_files()), auth=False, headers=ZIP)
        self.assertEqual(st, 401)
        st, _, _ = self.call("POST", "/api/admin.php?action=upload_plugin", make_zip(plugin_files()), csrf=False, headers=ZIP)
        self.assertEqual(st, 403)
        self.assertFalse(self.plugin_dir().exists())

    def test_upload_lists_untrusted_and_reads_its_changelog(self):
        st, data, _ = self.upload(plugin_files(changelog="## 1.0.0\n- **First**: it works\n"))
        self.assertEqual(st, 200, data)
        self.assertEqual((data["path"], data["version"], data["tier"]), ("tools/my-plugin", "1.0.0", "untrusted"))
        self.assertTrue((self.plugin_dir() / "index.js").is_file())
        st, data, _ = self.call("GET", "/api/admin.php?action=plugins")
        mine = [p for p in data["plugins"] if p["path"] == "tools/my-plugin"]
        self.assertEqual([p["trust"]["tier"] for p in mine], ["untrusted"])
        st, data, _ = self.call("GET", "/api/admin.php?action=plugin_changelog&path=tools/my-plugin")
        self.assertEqual((st, [v["version"] for v in data["versions"]]), (200, ["1.0.0"]))
        self.assertIn("First", data["versions"][0]["notes"])
        st, data, _ = self.call("GET", "/api/admin.php?action=plugin_changelog&path=tools/absent")
        self.assertEqual(st, 404)
        st, data, _ = self.call("GET", "/api/admin.php?action=plugin_changelog&path=../x")
        self.assertEqual(st, 400)

    def test_replace_is_explicit(self):
        self.assertEqual(self.upload(plugin_files(version="1.0.0"))[0], 200)
        st, data, _ = self.upload(plugin_files(version="1.1.0"))
        self.assertEqual((st, data["error"], data["installedVersion"], data["version"]), (409, "already_installed", "1.0.0", "1.1.0"))
        meta = json.loads((self.plugin_dir() / "plugin.json").read_text(encoding="utf-8"))
        self.assertEqual(meta["version"], "1.0.0", "a refused replace changes nothing")
        st, data, _ = self.upload(plugin_files(version="1.1.0"), replace=True)
        self.assertEqual((st, data["replaced"], data["previousVersion"]), (200, True, "1.0.0"))
        meta = json.loads((self.plugin_dir() / "plugin.json").read_text(encoding="utf-8"))
        self.assertEqual(meta["version"], "1.1.0")

    def test_refused_packages_change_nothing(self):
        before = sorted(p.name for p in (self.tree / "js" / "modules").rglob("*")) if (self.tree / "js" / "modules").exists() else []
        bad = {
            "not a zip": (b"this is not a zip", 400, "not_a_zip"),
            "traversal": (make_zip({**plugin_files(), "../escape.js": "x"}), 422, "bad_package"),
            "server script": (make_zip({**plugin_files("a1"), "run.php": "<?php"}), 422, "bad_package"),
            "unknown placement": (make_zip(plugin_files("a2", placement="widgets")), 422, "unsupported_placement"),
        }
        for name, (raw, status, code) in bad.items():
            with self.subTest(name):
                st, data, _ = self.call("POST", "/api/admin.php?action=upload_plugin", raw, headers=ZIP)
                self.assertEqual((st, data["error"]), (status, code), data)
        st, data, _ = self.call("POST", "/api/admin.php?action=upload_plugin", b"", headers=ZIP)
        self.assertEqual((st, data["error"]), (400, "empty_body"))
        after = sorted(p.name for p in (self.tree / "js" / "modules").rglob("*")) if (self.tree / "js" / "modules").exists() else []
        self.assertEqual(before, after)
        self.assertFalse((self.tree / "js" / "escape.js").exists())

    OVER = 8 * 1024 * 1024 + 10   # one byte past what a marketplace package may be

    def oversized(self):
        return b"PK\x03\x04" + b"0" * self.OVER, ZIP

    def test_oversized_body(self):
        raw, headers = self.oversized()
        st, data, _ = self.call("POST", "/api/admin.php?action=upload_plugin", raw, headers=headers)
        self.assertEqual(st, 413, data)
        self.assertIn(data["error"], ("too_large", "body_too_large"))


class PythonBackend(TwinCases, unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tree = Path(tempfile.mkdtemp(prefix="lumen-plugup-py-"))
        (cls.tree / "api").mkdir()
        _seed(cls.tree)
        keys = ("ROOT", "CRED_FILE", "CHANGELOG_DIR", "MODULES_DIR", "PLUGIN_SOURCES_FILE")
        cls._saved = {k: getattr(dev_server, k) for k in keys}
        dev_server.PLUGIN_SOURCES_FILE = cls.tree / "api" / "plugin-sources.json"
        dev_server.ROOT = cls.tree
        dev_server.CRED_FILE = cls.tree / "api" / "admin_credential.json"
        dev_server.CHANGELOG_DIR = cls.tree / "changelog"
        dev_server.MODULES_DIR = cls.tree / "js" / "modules"
        dev_server._write_credential_force("admin", PASSWORD)
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), dev_server.AdminHandler)
        cls.port = cls.httpd.server_address[1]
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        for k, v in cls._saved.items():
            setattr(dev_server, k, v)
        dev_server._BRUTE.clear()
        shutil.rmtree(cls.tree, ignore_errors=True)

    def setUp(self):
        self.cookie = self.csrf = None
        dev_server._BRUTE.clear()
        shutil.rmtree(self.tree / "js", ignore_errors=True)
        self.login()

    def oversized(self):
        # The server refuses on the announced length and closes before reading: send only
        # that length, or the client's own megabytes race the close (a reset, not a status).
        return b"PK\x03\x04", {**ZIP, "Content-Length": str(self.OVER)}


@unittest.skipUnless(_php_flags() is not None, "SKIP: php with ext-zip is not available")
class PhpBackend(TwinCases, unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tree = Path(tempfile.mkdtemp(prefix="lumen-plugup-php-"))
        (cls.tree / "api").mkdir()
        for f in (ROOT / "api").iterdir():
            if f.is_file() and f.suffix in (".php", ".pem"):
                shutil.copy(f, cls.tree / "api" / f.name)
        shutil.copy(ROOT / "router.php", cls.tree / "router.php")
        _seed(cls.tree)
        rec = dev_server._credential_record("admin", PASSWORD)
        (cls.tree / "api" / "admin_credential.json").write_text(json.dumps(rec), encoding="utf-8")
        cls.port = _free_port()
        cls.proc = subprocess.Popen([PHP, *_php_flags(), "-d", "display_errors=0", "-S", f"127.0.0.1:{cls.port}", "router.php"],
                                    cwd=str(cls.tree), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(200):
            try:
                socket.create_connection(("127.0.0.1", cls.port), timeout=0.2).close()
                break
            except OSError:
                time.sleep(0.05)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(timeout=10)
        shutil.rmtree(cls.tree, ignore_errors=True)

    def setUp(self):
        self.cookie = self.csrf = None
        shutil.rmtree(self.tree / "js", ignore_errors=True)
        self.login()


if __name__ == "__main__":
    unittest.main()
