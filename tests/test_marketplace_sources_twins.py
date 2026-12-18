"""Third-party marketplace sources, answered alike by both backends.

A small catalog server runs on 127.0.0.1 (LUMEN_MARKETPLACE_ALLOW_PRIVATE=1 lets the
platform reach it) and the same requests go to dev_server.py and to a throwaway copy
of the PHP tree under `php -S router.php`:

* a source is added only with the admin password, a well-formed key and a catalog that
  answers; it is saved (and survives), listed, and removable; the official one is not;
* the catalog of a source is annotated like the official one, its pictures come back
  through the platform (checked against their sha256 and their magic bytes);
* a plugin of a source is installed UNTRUSTED (not in the trust store, listed as such,
  its source recorded) — never approved for the operator; an update replaces it and it
  must be approved again; a package that does not match its declared sha256 changes
  nothing; a plugin installed from one source is not "updated" from another;
* a signed source is verified fail-closed, a redirect is never followed.

The address rules themselves (https only, public addresses only) are checked in
process: tests/test_plugin_changelog.py (Python) and test_marketplace_sources_php.php.

Run: python tests/test_marketplace_sources_twins.py
"""
import hashlib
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
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import dev_server  # noqa: E402
import ed25519_pure as ed  # noqa: E402

PASSWORD = "test-password-1234"
PNG = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
       b"\x00\x00\x00\rIDATx\x9cc\xf8\xff\xff?\x00\x05\xfe\x02\xfe\xa7\x9a\xa0\xa0\x00\x00\x00\x00IEND\xaeB`\x82")
SEED = bytes(range(32))
PUB = ed.publickey(SEED).hex()


def _find_php():
    for cand in ("php", r"C:\php-portable\php.exe"):
        p = shutil.which(cand) or (cand if os.path.isfile(cand) else None)
        if p:
            return p
    return None


PHP = _find_php()


def _php_flags():
    if not PHP:
        return None
    def has(flags, ext):
        r = subprocess.run([PHP, *flags, "-m"], capture_output=True, text=True)
        return ext in r.stdout.lower().split()
    extdir = Path(PHP).parent / "ext"
    flags = []
    for ext in ("zip", "sodium", "curl", "openssl"):
        if not has(flags, ext) and (extdir / f"php_{ext}.dll").exists():
            if not flags:
                flags = ["-d", f"extension_dir={extdir}"]
            flags += ["-d", f"extension={ext}"]
    return flags if has(flags, "zip") else None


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


SECTIONS = [{"title": "What it does", "text": "Line one.\n\n- a\n- b", "image": 0}, {"title": "No picture", "text": "Plain", "image": 7}, {"title": "", "text": ""}]


def plugin_zip(pid="market-tool", version="1.0.0", placement="tools"):
    return make_zip({
        "plugin.json": json.dumps({"id": pid, "name": "Market tool", "version": version, "placement": placement,
                                   "description": "from a source", "logo": "logo.png",
                                   "images": [{"path": "cover.png", "caption": "A real capture"}],
                                   "sections": SECTIONS}),
        "index.js": "/* " + version + " */", "cover.png": PNG, "logo.png": PNG,
        "CHANGELOG.md": f"## {version}\n- **Change**: {version}\n"})


class Market:
    """The catalog server: a mutable path -> (status, headers, body) table."""

    def __init__(self):
        self.routes = {}
        market = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                status, headers, body = market.routes.get(self.path, (404, {}, b"not found"))
                self.send_response(status)
                for k, v in headers.items():
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.port}"

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def publish(self, plugins, sign=True, tamper=False):
        """plugins: [(id, version, zip bytes, declared sha or None)]."""
        entries = []
        for pid, version, data, sha in plugins:
            self.routes[f"/{pid}-{version}.zip"] = (200, {}, data)
            entries.append({"id": pid, "name": pid.title(), "placement": "tools", "latestVersion": version,
                            "platformCompat": ">=1.0.0", "description": "A tool from a source", "creator": "Lab",
                            "assetUrl": f"{self.base}/{pid}-{version}.zip",
                            "sha256": sha or hashlib.sha256(data).hexdigest(),
                            "images": [{"url": f"{self.base}/cover.png", "sha256": hashlib.sha256(PNG).hexdigest(),
                                        "caption": "A real capture"}],
                            "logo": {"url": f"{self.base}/logo.png", "sha256": hashlib.sha256(PNG).hexdigest()},
                            "sections": SECTIONS,
                            "publishedAt": "2026-12-10",
                            "changelog": [{"version": version, "date": "2026-12-10", "notes": "- **Change**: " + version}]})
        self.routes["/cover.png"] = (200, {}, PNG)
        self.routes["/logo.png"] = (200, {}, PNG)
        raw = json.dumps({"version": 1, "plugins": entries}).encode()
        self.routes["/catalog.json"] = (200, {}, raw)
        sig = ed.sign(SEED, raw if not tamper else raw + b" ")
        self.routes["/catalog.json.sig"] = (200, {}, sig.hex().encode())
        self.routes["/redirect.json"] = (302, {"Location": f"{self.base}/catalog.json"}, b"")


class Cases:
    tree: Path
    market: Market

    def call(self, method, path, body=None, auth=True, csrf=True):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)
        h = {}
        if auth and self.cookie:
            h["Cookie"] = self.cookie
        if auth and csrf and self.csrf:
            h["X-CSRF-Token"] = self.csrf
        raw = None
        if body is not None:
            raw = json.dumps(body).encode()
            h["Content-Type"] = "application/json"
        elif method == "POST":
            raw = b""
        try:
            conn.request(method, path, body=raw, headers=h)
            res = conn.getresponse()
            data = res.read()
            try:
                parsed = json.loads(data.decode("utf-8") or "null")
            except ValueError:
                parsed = None
            return res.status, parsed, dict(res.getheaders()), data
        finally:
            conn.close()

    def login(self):
        st, data, hdrs, _ = self.call("POST", "/api/auth.php?action=login", {"username": "admin", "password": PASSWORD}, auth=False)
        self.assertEqual(st, 200, data)
        jar = {}
        for k, v in self.call_headers_cookie(hdrs):
            jar[k] = v
        self.cookie = "; ".join(f"{k}={v}" for k, v in jar.items() if v and v != "deleted")
        self.csrf = data["csrf"]

    @staticmethod
    def call_headers_cookie(hdrs):
        for k, v in hdrs.items():
            if k.lower() == "set-cookie":
                name, _, val = v.split(";")[0].partition("=")
                yield name.strip(), val

    def add(self, url=None, name="Lab", pubkey="", password=PASSWORD):
        return self.call("POST", "/api/admin.php?action=marketplace_source_add",
                         {"url": url or f"{self.market.base}/catalog.json", "name": name, "pubkey": pubkey, "password": password})[:2]

    def sources(self):
        return self.call("GET", "/api/admin.php?action=marketplace_sources")[1]["sources"]

    def install(self, sid, pid="market-tool", update=False):
        return self.call("POST", "/api/admin.php?action=" + ("update_plugin" if update else "install_plugin"),
                         {"id": pid, "source": sid})[:2]

    def plugin_dir(self, pid="market-tool"):
        return self.tree / "js" / "modules" / "tools" / pid

    def trusted_paths(self):
        p = self.tree / "api" / "plugin-trust.json"
        return [a.get("path") for a in json.loads(p.read_text(encoding="utf-8")).get("approvals", [])] if p.exists() else []

    def sid(self):
        return next(s["id"] for s in self.sources() if not s["official"])

    # ── adding a source ─────────────────────────────────────────────────────────

    def test_adding_a_source(self):
        self.market.publish([("market-tool", "1.0.0", plugin_zip(), None)], sign=False)
        st, data = self.add(password="wrong")
        self.assertEqual((st, data["error"]), (401, "bad_password"))
        st, data = self.add(pubkey="not-a-key")
        self.assertEqual((st, data["error"]), (422, "bad_source_key"))
        st, data = self.add(url="ftp://example.com/c.json")
        self.assertEqual((st, data["error"], data["reason"]), (422, "bad_source_url", "https_required"))
        st, data = self.add(url=f"{self.market.base}/missing.json")
        self.assertEqual((st, data["error"]), (422, "source_unusable"))
        self.assertEqual([s["id"] for s in self.sources()], ["official"], "a refused source is not saved")
        st, data = self.add()
        self.assertEqual(st, 200, data)
        self.assertEqual((data["plugins"], data["source"]["signed"], data["source"]["official"]), (1, False, False))
        st, data = self.add()
        self.assertEqual((st, data["error"]), (409, "source_exists"))
        listed = self.sources()
        self.assertEqual([s["official"] for s in listed], [True, False])
        saved = json.loads((self.tree / "api" / "marketplace-sources.json").read_text(encoding="utf-8"))
        self.assertEqual([s["url"] for s in saved["sources"]], [f"{self.market.base}/catalog.json"])
        st, data, _, _ = self.call("POST", "/api/admin.php?action=marketplace_source_remove", {"id": "official"})
        self.assertEqual((st, data["error"]), (400, "official_source"))
        st, data, _, _ = self.call("POST", "/api/admin.php?action=marketplace_source_remove", {"id": "s-nope"})
        self.assertEqual(st, 404)
        st, data, _, _ = self.call("POST", "/api/admin.php?action=marketplace_source_remove", {"id": self.sid()})
        self.assertEqual(st, 200, data)
        self.assertEqual([s["id"] for s in self.sources()], ["official"])

    def test_writes_need_a_session_and_a_token(self):
        for csrf, auth in ((True, False), (False, True)):
            st, _, _, _ = self.call("POST", "/api/admin.php?action=marketplace_source_add",
                                    {"url": f"{self.market.base}/catalog.json", "password": PASSWORD}, auth=auth, csrf=csrf)
            self.assertIn(st, (401, 403))
        self.assertEqual([s["id"] for s in self.sources()], ["official"])

    def test_a_redirecting_catalog_is_refused(self):
        self.market.publish([("market-tool", "1.0.0", plugin_zip(), None)])
        st, data = self.add(url=f"{self.market.base}/redirect.json")
        self.assertEqual((st, data["error"]), (422, "source_unusable"))

    def test_signed_sources(self):
        if not self.can_verify:
            self.skipTest("SKIP: this PHP has no sodium")
        self.market.publish([("market-tool", "1.0.0", plugin_zip(), None)])
        st, data = self.add(pubkey=PUB)
        self.assertEqual((st, data["source"]["signed"]), (200, True), data)
        st, _, _, _ = self.call("POST", "/api/admin.php?action=marketplace_source_remove", {"id": self.sid()})
        self.market.publish([("market-tool", "1.0.0", plugin_zip(), None)], tamper=True)
        st, data = self.add(pubkey=PUB)
        self.assertEqual((st, data["error"], data["reason"]), (422, "source_unusable", "signature_invalid"))
        self.market.routes.pop("/catalog.json.sig")
        st, data = self.add(pubkey=PUB)
        self.assertEqual((st, data["reason"]), (422, "signature_missing"))
        self.assertEqual([s["id"] for s in self.sources()], ["official"])

    # ── browsing, installing, updating ─────────────────────────────────────────

    def test_catalog_cards_and_pictures(self):
        self.market.publish([("market-tool", "1.0.0", plugin_zip(), None)])
        self.assertEqual(self.add()[0], 200)
        sid = self.sid()
        self.drop_cache()
        st, data, _, _ = self.call("GET", f"/api/admin.php?action=marketplace_catalog&source={sid}")
        self.assertEqual(st, 200, data)
        card = data["plugins"][0]
        self.assertEqual((card["id"], card["source"], card["installed"], card["publishedAt"]), ("market-tool", sid, False, "2026-12-10"))
        self.assertEqual([n["version"] for n in card["notes"]], ["1.0.0"])
        self.assertEqual([n["version"] for n in card["history"]], ["1.0.0"], "the version history is on the card")
        self.assertEqual(len(card["images"]), 1)
        self.assertEqual(card["imageCaptions"], ["A real capture"])
        # the Description block: an image index out of range is dropped, an empty section is not kept
        self.assertEqual(card["sections"], [
            {"title": "What it does", "text": "Line one.\n\n- a\n- b", "image": 0},
            {"title": "No picture", "text": "Plain", "image": None}])
        self.assertTrue(card["logo"].endswith("&n=logo"))
        st, _, hdrs, body = self.call("GET", "/" + card["logo"])
        self.assertEqual((st, body, hdrs.get("Content-Type")), (200, PNG, "image/png"))
        self.assertNotIn("assetUrl", card, "the package address is not handed to the page")
        st, _, hdrs, body = self.call("GET", "/" + card["images"][0])
        self.assertEqual((st, body), (200, PNG))
        self.assertEqual(hdrs.get("Content-Type"), "image/png")
        self.assertEqual(hdrs.get("X-Content-Type-Options", "").lower(), "nosniff")
        # a picture that does not match its declared hash, or is not an image, is not served
        self.market.routes["/cover.png"] = (200, {}, PNG + b"x")
        self.drop_image_cache()
        st, _, _, _ = self.call("GET", "/" + card["images"][0])
        self.assertEqual(st, 502)
        self.market.routes["/cover.png"] = (200, {}, b"<svg onload=alert(1)>")
        st, _, _, _ = self.call("GET", "/" + card["images"][0])
        self.assertEqual(st, 502)
        st, _, _, _ = self.call("GET", f"/api/admin.php?action=marketplace_image&source={sid}&id=market-tool&n=9")
        self.assertEqual(st, 404)
        st, _, _, _ = self.call("GET", "/api/admin.php?action=marketplace_image&source=s-unknown&id=market-tool&n=0")
        self.assertEqual(st, 404)

    def test_install_is_untrusted_and_update_needs_approval_again(self):
        self.market.publish([("market-tool", "1.0.0", plugin_zip(version="1.0.0"), None)])
        self.assertEqual(self.add()[0], 200)
        sid = self.sid()
        st, data = self.install(sid)
        self.assertEqual(st, 200, data)
        self.assertEqual((data["tier"], data["source"], data["version"]), ("untrusted", sid, "1.0.0"))
        self.assertTrue((self.plugin_dir() / "index.js").is_file())
        self.assertNotIn("tools/market-tool", self.trusted_paths(), "a third-party plugin is never approved for the operator")
        st, data, _, _ = self.call("GET", "/api/admin.php?action=plugins")
        mine = next(p for p in data["plugins"] if p["path"] == "tools/market-tool")
        self.assertEqual((mine["trust"]["tier"], mine["source"], mine["description"]), ("untrusted", sid, "from a source"))
        self.assertEqual(mine["images"], ["js/modules/tools/market-tool/cover.png"])
        self.assertEqual(mine["imageCaptions"], ["A real capture"])
        self.assertEqual(mine["logo"], "js/modules/tools/market-tool/logo.png")
        self.assertEqual([s["image"] for s in mine["sections"]], [0, None])
        self.assertEqual(self.install(sid)[1]["error"], "already_installed")
        # the catalog now knows it, and an update appears when the source moves on
        self.market.publish([("market-tool", "1.1.0", plugin_zip(version="1.1.0"), None)])
        self.drop_cache()
        card = self.call("GET", f"/api/admin.php?action=marketplace_catalog&source={sid}")[1]["plugins"][0]
        self.assertEqual((card["installed"], card["installedVersion"], card["installedFrom"], card["updateAvailable"]),
                         (True, "1.0.0", sid, True))
        self.assertEqual([n["version"] for n in card["notes"]], ["1.1.0"])
        st, data = self.install(sid, update=True)
        self.assertEqual((st, data["tier"], data["previousVersion"], data["version"]), (200, "untrusted", "1.0.0", "1.1.0"), data)
        self.assertNotIn("tools/market-tool", self.trusted_paths())

    def test_a_package_that_does_not_match_its_hash_changes_nothing(self):
        self.market.publish([("market-tool", "1.0.0", plugin_zip(), "0" * 64)])
        self.assertEqual(self.add()[0], 200)
        st, data = self.install(self.sid())
        self.assertEqual((st, data["error"]), (502, "install_failed"))
        self.assertFalse(self.plugin_dir().exists())
        mods = self.tree / "js" / "modules"
        self.assertEqual([p.name for p in mods.iterdir()] if mods.exists() else [], [], "no staging folder is left")

    def test_a_package_for_another_plugin_is_refused(self):
        wrong = plugin_zip(pid="other-tool")
        self.market.publish([("market-tool", "1.0.0", wrong, None)])
        self.assertEqual(self.add()[0], 200)
        st, data = self.install(self.sid())
        self.assertEqual((st, data["error"]), (502, "install_failed"))
        self.assertFalse((self.tree / "js" / "modules" / "tools" / "other-tool").exists())

    def test_a_plugin_is_updated_only_from_the_source_it_came_from(self):
        self.market.publish([("market-tool", "1.0.0", plugin_zip(), None)])
        self.assertEqual(self.add()[0], 200)
        sid = self.sid()
        self.assertEqual(self.install(sid)[0], 200)
        other = Market()
        try:
            other.publish([("market-tool", "9.9.9", plugin_zip(version="9.9.9"), None)])
            st, data = self.add(url=f"{other.base}/catalog.json", name="Other")
            self.assertEqual(st, 200, data)
            osid = next(s["id"] for s in self.sources() if s["name"] == "Other")
            self.drop_cache()
            card = self.call("GET", f"/api/admin.php?action=marketplace_catalog&source={osid}")[1]["plugins"][0]
            self.assertEqual((card["installed"], card["installedFrom"], card["updateAvailable"]), (True, sid, False))
            st, data = self.install(osid, update=True)
            self.assertEqual((st, data["error"]), (409, "other_source"))
        finally:
            other.stop()


class PythonBackend(Cases, unittest.TestCase):
    can_verify = True

    @classmethod
    def setUpClass(cls):
        cls.tree = Path(tempfile.mkdtemp(prefix="lumen-mkts-py-"))
        (cls.tree / "api").mkdir()
        (cls.tree / "changelog").mkdir()
        (cls.tree / "changelog" / f"changelog_{dev_server._max_version(ROOT / 'changelog')}.md").write_text("x", encoding="utf-8")
        cls._saved = {k: getattr(dev_server, k) for k in (
            "ROOT", "CRED_FILE", "CHANGELOG_DIR", "MODULES_DIR", "TRUST_FILE", "MKT_SOURCES_FILE",
            "PLUGIN_SOURCES_FILE", "MKT_CACHE_DIR", "_MKT_ALLOW_PRIVATE")}
        dev_server.ROOT = cls.tree
        dev_server.CRED_FILE = cls.tree / "api" / "admin_credential.json"
        dev_server.CHANGELOG_DIR = cls.tree / "changelog"
        dev_server.MODULES_DIR = cls.tree / "js" / "modules"
        dev_server.TRUST_FILE = cls.tree / "api" / "plugin-trust.json"
        dev_server.MKT_SOURCES_FILE = cls.tree / "api" / "marketplace-sources.json"
        dev_server.PLUGIN_SOURCES_FILE = cls.tree / "api" / "plugin-sources.json"
        dev_server.MKT_CACHE_DIR = cls.tree / "api" / "marketplace-cache"
        dev_server._MKT_ALLOW_PRIVATE = True
        dev_server._write_credential_force("admin", PASSWORD)
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), dev_server.AdminHandler)
        cls.port = cls.httpd.server_address[1]
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()
        cls.market = Market()

    @classmethod
    def tearDownClass(cls):
        cls.market.stop()
        cls.httpd.shutdown()
        cls.httpd.server_close()
        for k, v in cls._saved.items():
            setattr(dev_server, k, v)
        dev_server._BRUTE.clear()
        shutil.rmtree(cls.tree, ignore_errors=True)

    def setUp(self):
        self.cookie = self.csrf = None
        dev_server._BRUTE.clear()
        dev_server._MKT_CATALOG_CACHE.clear()
        for name in ("js", "api/marketplace-sources.json", "api/plugin-sources.json", "api/marketplace-cache", "api/plugin-trust.json"):
            p = self.tree / name
            shutil.rmtree(p, ignore_errors=True) if p.is_dir() else p.unlink(missing_ok=True)
        self.market.routes.clear()
        self.login()

    def drop_cache(self):
        dev_server._MKT_CATALOG_CACHE.clear()

    def drop_image_cache(self):
        shutil.rmtree(self.tree / "api" / "marketplace-cache", ignore_errors=True)


@unittest.skipUnless(_php_flags() is not None, "SKIP: php with ext-zip is not available")
class PhpBackend(Cases, unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.flags = _php_flags()
        cls.can_verify = "sodium" in subprocess.run([PHP, *cls.flags, "-m"], capture_output=True, text=True).stdout.lower().split()
        cls.tree = Path(tempfile.mkdtemp(prefix="lumen-mkts-php-"))
        (cls.tree / "api").mkdir()
        for f in (ROOT / "api").iterdir():
            if f.is_file() and f.suffix in (".php", ".pem"):
                shutil.copy(f, cls.tree / "api" / f.name)
        shutil.copy(ROOT / "router.php", cls.tree / "router.php")
        (cls.tree / "changelog").mkdir()
        (cls.tree / "changelog" / f"changelog_{dev_server._max_version(ROOT / 'changelog')}.md").write_text("x", encoding="utf-8")
        (cls.tree / "api" / "admin_credential.json").write_text(json.dumps(dev_server._credential_record("admin", PASSWORD)), encoding="utf-8")
        cls.port = _free_port()
        env = {**os.environ, "LUMEN_MARKETPLACE_ALLOW_PRIVATE": "1"}
        cls.proc = subprocess.Popen([PHP, *cls.flags, "-d", "display_errors=0", "-S", f"127.0.0.1:{cls.port}", "router.php"],
                                    cwd=str(cls.tree), env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(200):
            try:
                socket.create_connection(("127.0.0.1", cls.port), timeout=0.2).close()
                break
            except OSError:
                time.sleep(0.05)
        cls.market = Market()

    @classmethod
    def tearDownClass(cls):
        cls.market.stop()
        cls.proc.terminate()
        cls.proc.wait(timeout=10)
        shutil.rmtree(cls.tree, ignore_errors=True)

    def setUp(self):
        self.cookie = self.csrf = None
        for name in ("js", "api/marketplace-sources.json", "api/plugin-sources.json", "api/marketplace-cache", "api/plugin-trust.json"):
            p = self.tree / name
            shutil.rmtree(p, ignore_errors=True) if p.is_dir() else p.unlink(missing_ok=True)
        self.market.routes.clear()
        self.login()

    def drop_cache(self):
        for f in (self.tree / "api" / "marketplace-cache").glob("catalog-*.json"):
            f.unlink()

    def drop_image_cache(self):
        for f in (self.tree / "api" / "marketplace-cache").glob("*.img"):
            f.unlink()


if __name__ == "__main__":
    unittest.main()
