"""Switching a host's update source to a fork, and back — both backends over HTTP.

A stand-in for GitHub runs on 127.0.0.1 (LUMEN_GITHUB_API_BASE / LUMEN_GITHUB_WEB_BASE
point both backends at it). It serves a fork ``lab/lumen3D`` whose latest release is
signed with the fork's own key and carries its ``fork.json``. The same requests go to
dev_server.py (in process) and to a throwaway copy of the PHP tree under
``php -S router.php``:

* ``fork_probe`` reads the identity, proves it with the fork's signed SHA256SUMS,
  refuses a forged signature, a fork.json naming another repository, a release
  without identity, the official repository and a non-GitHub address; it reports the
  key fingerprint, the frozen-core comparison and the plugins the switch disables;
* ``fork_switch`` needs the password, the fork's name typed and the identity the
  operator saw; it records the channel (pending) and starts the FORCED reinstall —
  the same version number as the one installed. PHP applies it in the request
  (fork.json and an edition-stamped version.json land, a file the previous release
  shipped and the fork does not is removed, the channel is marked installed);
  Python's background pipeline is replaced by a recorder and its verification steps
  (signature with the fork key, staged identity) are run on the real download;
* after the switch the official plugin is refused for its edition, forcing it lets it
  through discovery with ``editionForced``, unforcing withdraws it;
* a tag the fork republishes with other bytes is offered as a reinstall;
* ``official_switch`` / ``channel_cancel`` go back;
* a release whose frozen-core manifest hides a change is refused at install
  (``frozen_manifest_false``), a fork sharing the installed edition from another
  repository is refused (``edition_in_use``), a switch whose files are in place cannot
  be cancelled (``partial_switch``), and a PHP copy interrupted after version.json
  is finished by its retry (``api/.update-partial.json``).

Run: python tests/test_fork_channel_twins.py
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
import update_channel as uc  # noqa: E402

PASSWORD = "test-password-1234"
FORK_SEED = bytes(range(1, 33))
FORK_PUB = ed.publickey(FORK_SEED).hex()
MKT_PUB = ed.publickey(bytes(range(2, 34))).hex()
REPO = "lab/lumen3D"
VERSION = dev_server._max_version(ROOT / "changelog")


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
    return flags if (has(flags, "zip") and has(flags, "sodium") and has(flags, "curl")) else None


def _free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


class GitHub:
    """GitHub's API and release downloads: a mutable path -> (status, body) table."""

    def __init__(self):
        self.routes = {}
        gh = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                status, body = gh.routes.get(self.path.split("?")[0], (404, b'{"message":"Not Found"}'))
                self.send_response(status)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def release(self, *, name="lab", repo=REPO, version=VERSION, sign_with=FORK_SEED, identity_repo=None,
                with_identity=True, marker="v1", is_fork=True, frozen_lies=False):
        fork = {"schema": "lumen-fork/1", "name": name, "repo": identity_repo or repo, "base": VERSION,
                "releasePubkey": FORK_PUB,
                "marketplace": {"catalog": "https://raw.githubusercontent.com/lab/lumen3D/main/marketplace/marketplace-catalog.json",
                                "pubkey": MKT_PUB}}
        fork_bytes = json.dumps(fork, indent=2).encode()
        files = {
            "index.html": b"<!doctype html><title>fork</title>", "viewer.html": b"v", "admpan.html": b"a",
            "dev_server.py": b"# stub\n", "js/core/plugin-registry.js": b"/* stub */",
            "lang/en.json": b"{}", "api/.htaccess": b"Require all denied\n", "css/fork.css": marker.encode(),
            f"changelog/changelog_{version}.md": b"# fork\n", "fork.json": fork_bytes,
        }
        manifest = {"web": version, "edition": f"fork_{name}",
                    "files": {k: hashlib.sha256(v).hexdigest() for k, v in files.items()}}
        files["version.json"] = json.dumps(manifest).encode()
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            for k, v in sorted(files.items()):
                z.writestr(k, v)
        zip_bytes = buf.getvalue()
        # The fork's frozen manifest describes the files it ships (or, to be refused,
        # claims one of them is the official one).
        with tempfile.TemporaryDirectory() as tmp:
            for k, v in files.items():
                (Path(tmp) / k).parent.mkdir(parents=True, exist_ok=True)
                (Path(tmp) / k).write_bytes(v)
            units = uc.frozen_units(Path(tmp))
        if frozen_lies:
            units["js/core/plugin-registry.js"] = uc.frozen_units(ROOT)["js/core/plugin-registry.js"]
        frozen = json.dumps({"schema": uc.FROZEN_SCHEMA, "version": version, "edition": f"fork_{name}",
                             "units": units}).encode()
        assets = {f"lumen3d-web-{version}.zip": zip_bytes, f"lumen3d-frozen-{version}.json": frozen}
        if with_identity:
            assets["fork.json"] = fork_bytes
        sums = "".join(f"{hashlib.sha256(v).hexdigest()}  {k}\n" for k, v in assets.items()).encode()
        assets["SHA256SUMS"] = sums
        assets["SHA256SUMS.sig"] = (ed.sign(sign_with, sums).hex() + "\n").encode()
        dl = f"{self.base}/{repo}/releases/download/v{version}"
        for k, v in assets.items():
            self.routes[f"/{repo}/releases/download/v{version}/{k}"] = (200, v)
        rel = {"tag_name": f"v{version}", "html_url": f"{self.base}/{repo}/releases/tag/v{version}",
               "published_at": "2026-12-17T10:00:00Z", "body": "fork notes",
               "assets": [{"name": k, "size": len(v), "browser_download_url": f"{dl}/{k}"} for k, v in assets.items()]}
        self.routes[f"/repos/{repo}"] = (200, json.dumps({"full_name": repo, "fork": is_fork,
                                                          "source": {"full_name": "nutchaxo/lumen3D"}}).encode())
        self.routes[f"/repos/{repo}/releases/latest"] = (200, json.dumps(rel).encode())
        return {"zip": zip_bytes, "fork": fork, "sums": sums}


class Cases:
    tree: Path
    gh: GitHub

    # ── HTTP helpers ─────────────────────────────────────────────────────────
    def call(self, method, path, body=None, auth=True):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=60)
        h = {}
        if auth and self.cookie:
            h["Cookie"] = self.cookie
            h["X-CSRF-Token"] = self.csrf or ""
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
                parsed = {"_raw": data[:400].decode("utf-8", "replace")}
            return res.status, parsed, dict(res.getheaders())
        finally:
            conn.close()

    def login(self):
        st, data, hdrs = self.call("POST", "/api/auth.php?action=login", {"username": "admin", "password": PASSWORD}, auth=False)
        self.assertEqual(st, 200, data)
        jar = {}
        for k, v in hdrs.items():
            if k.lower() == "set-cookie":
                name, _, val = v.split(";")[0].partition("=")
                jar[name.strip()] = val
        self.cookie = "; ".join(f"{k}={v}" for k, v in jar.items() if v and v != "deleted")
        self.csrf = data["csrf"]

    def admin(self, action, body=None):
        if body is None:
            return self.call("GET", f"/api/admin.php?action={action}")[:2]
        return self.call("POST", f"/api/admin.php?action={action}", body)[:2]

    def channel_doc(self):
        p = self.tree / "api" / "update-channel.json"
        return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None

    # ── the scenario ─────────────────────────────────────────────────────────
    def install_official_plugin(self):
        d = self.tree / "js" / "modules" / "tools" / "off-tool"
        d.mkdir(parents=True, exist_ok=True)
        (d / "plugin.json").write_text(json.dumps({"id": "off-tool", "name": "Official tool", "placement": "tools",
                                                   "version": "1.0.0", "platformCompat": ">=1.0.0"}), encoding="utf-8")
        (d / "index.js").write_text("/* official */", encoding="utf-8")
        h = dev_server._plugin_hash(dev_server._plugin_file_hashes(d))
        (self.tree / "api" / "plugin-trust.json").write_text(json.dumps({"approvals": [
            {"path": "tools/off-tool", "sha256": h, "mode": "trusted", "caps": [], "at": "t", "by": "admin"}]}), encoding="utf-8")

    def discovered(self):
        st, data, _ = self.call("GET", self.plugins_url, auth=False)
        self.assertEqual(st, 200, data)
        return {p["path"]: p for p in data["plugins"]}

    def test_probe_refusals(self):
        self.gh.release()
        st, data = self.admin("fork_probe", {"url": "https://gitlab.com/lab/lumen3D"})
        self.assertEqual((st, data["error"]), (422, "bad_repo_url"))
        st, data = self.admin("fork_probe", {"url": "https://github.com/nutchaxo/lumen3D"})
        self.assertEqual((st, data["error"]), (409, "official_repo"))
        st, data = self.admin("fork_probe", {"url": "https://github.com/lab/absent"})
        self.assertEqual((st, data["error"]), (404, "not_found"))
        self.gh.release(sign_with=bytes(range(5, 37)))
        st, data = self.admin("fork_probe", {"url": "https://github.com/lab/lumen3D"})
        self.assertEqual((st, data["error"]), (422, "signature_invalid"), "a release not signed by the key fork.json declares")
        self.gh.release(identity_repo="someone/else")
        st, data = self.admin("fork_probe", {"url": "https://github.com/lab/lumen3D"})
        self.assertEqual((st, data["error"]), (409, "repo_mismatch"))
        self.gh.release(with_identity=False)
        st, data = self.admin("fork_probe", {"url": "https://github.com/lab/lumen3D"})
        self.assertEqual((st, data["error"]), (422, "no_fork_identity"))
        self.assertIsNone(self.channel_doc(), "a probe changes nothing")

    def test_switch_and_back(self):
        self.install_official_plugin()
        (self.tree / "old-only.txt").write_text("shipped by the previous release", encoding="utf-8")
        (self.tree / "version.json").write_text(json.dumps({"web": VERSION, "edition": "official", "files": {
            "old-only.txt": hashlib.sha256(b"x").hexdigest(), "index.html": "0" * 64}}), encoding="utf-8")
        rel = self.gh.release(is_fork=False)

        st, ch = self.admin("update_channel")
        self.assertEqual((st, ch["channel"], ch["pending"], ch["installedEdition"]), (200, "official", False, "official"))
        self.assertIn("tools/off-tool", self.discovered())

        st, probe = self.admin("fork_probe", {"url": "https://github.com/lab/lumen3D/"})
        self.assertEqual(st, 200, probe)
        self.assertEqual((probe["repo"], probe["edition"], probe["displayVersion"], probe["isFork"]),
                         (REPO, "fork_lab", f"{VERSION}-fork_lab", False))
        self.assertEqual(probe["fingerprint"], uc.key_fingerprint(FORK_PUB))
        self.assertEqual(probe["frozen"]["status"], "unavailable", "no official reference on the stand-in")
        self.assertEqual([p["path"] for p in probe["plugins"]["disabled"]], ["tools/off-tool"])
        for w in ("not_github_fork", "frozen_unavailable", "plugins_disabled"):
            self.assertIn(w, probe["warnings"])

        body = {"url": "lab/lumen3D", "identityHash": probe["identityHash"], "confirmName": "lab", "password": PASSWORD}
        st, data = self.admin("fork_switch", {**body, "password": "wrong"})
        self.assertEqual((st, data["error"]), (401, "bad_password"))
        st, data = self.admin("fork_switch", {**body, "confirmName": "Lab"})
        self.assertEqual((st, data["error"]), (422, "confirm_mismatch"))
        st, data = self.admin("fork_switch", {**body, "identityHash": "0" * 64})
        self.assertEqual((st, data["error"]), (409, "identity_changed"))
        self.assertIsNone(self.channel_doc())

        st, data = self.admin("fork_switch", body)
        self.assertEqual(st, 200, data)
        self.assertTrue(data["updateStarted"], data)
        self.after_switch_applied(rel)

        doc = self.channel_doc()
        self.assertEqual((doc["channel"], doc["pending"], doc["installedTag"]), ("fork", False, VERSION))
        self.assertEqual(doc["installedZip"], hashlib.sha256(rel["zip"]).hexdigest())
        st, v = self.admin("version")
        self.assertEqual((v["edition"], v["displayVersion"], v["channel"], v["repo"]), ("fork_lab", f"{VERSION}-fork_lab", "fork", REPO))
        st, h, _ = self.call("GET", "/api/health", auth=False) if self.has_health else (200, {"edition": "fork_lab"}, {})
        self.assertEqual(h["edition"], "fork_lab")

        # The official plugin: refused for its edition, forceable, then withdrawn again.
        st, data = self.admin("plugins")
        off = next(p for p in data["plugins"] if p["path"] == "tools/off-tool")
        self.assertEqual((off["compat"], off["editionOk"], off["versionOk"], off["editionForced"]), (False, False, True, False))
        self.assertNotIn("tools/off-tool", self.discovered())
        st, data = self.admin("plugin_force_edition", {"path": "tools/off-tool", "force": True})
        self.assertEqual((st, data["editionForced"]), (200, True), data)
        found = self.discovered()
        self.assertIn("tools/off-tool", found)
        self.assertTrue(found["tools/off-tool"]["trust"].get("editionForced"))
        (self.tree / "js" / "modules" / "tools" / "off-tool" / "index.js").write_text("/* changed */", encoding="utf-8")
        self.touch_plugins()
        self.assertNotIn("tools/off-tool", self.discovered(), "forced for its bytes, not for whatever comes next")
        (self.tree / "js" / "modules" / "tools" / "off-tool" / "index.js").write_text("/* official */", encoding="utf-8")
        self.touch_plugins()
        st, data = self.admin("plugin_force_edition", {"path": "tools/off-tool", "force": False})
        self.assertEqual(st, 200, data)
        self.assertNotIn("tools/off-tool", self.discovered())

        # Same tag, other bytes: offered as a reinstall.
        st, chk = self.admin("update_check")
        self.assertEqual((chk["available"], chk["channel"], chk["edition"]), (False, "fork", "fork_lab"), chk)
        self.gh.release(marker="v2")
        st, chk = self.admin("update_check")
        self.assertEqual((chk["available"], chk["mode"], chk["latestLabel"]), (True, "reinstall", f"{VERSION}-fork_lab"), chk)

        # Back to the official repository: the switch is recorded, its reinstall cannot
        # start here (no official release on the stand-in), and it can be cancelled.
        st, data = self.admin("official_switch", {"confirm": "nope", "password": PASSWORD})
        self.assertEqual((st, data["error"]), (422, "confirm_mismatch"))
        st, data = self.admin("official_switch", {"confirm": "official", "password": PASSWORD})
        self.assertEqual(st, 200, data)
        self.assertFalse(data["updateStarted"])
        st, ch = self.admin("update_channel")
        self.assertEqual((ch["channel"], ch["pending"], ch["installedEdition"], ch["canCancel"]), ("official", True, "fork_lab", True))
        st, chk = self.admin("update_check")
        self.assertEqual(chk["channel"], "official")
        st, data = self.admin("channel_cancel", {})
        self.assertEqual(st, 200, data)
        st, ch = self.admin("update_channel")
        self.assertEqual((ch["channel"], ch["pending"]), ("fork", False))
        st, data = self.admin("channel_cancel", {})
        self.assertEqual((st, data["error"]), (409, "not_pending"))

    def test_lying_frozen_manifest_is_refused(self):
        """What the operator was shown about the frozen core must be true of the code
        installed: a manifest claiming an edited file is the official one is refused."""
        self.gh.release(is_fork=False, frozen_lies=True)
        st, probe = self.admin("fork_probe", {"url": "lab/lumen3D"})
        self.assertEqual(st, 200, probe)
        st, data = self.admin("fork_switch", {"url": "lab/lumen3D", "identityHash": probe["identityHash"],
                                              "confirmName": "lab", "password": PASSWORD})
        self.assertEqual(st, 200, data)
        self.assert_frozen_refused(data)
        self.assertFalse((self.tree / "fork.json").exists(), "nothing of the release was installed")

    def test_same_name_other_fork_is_refused(self):
        """Two repositories with one name share an edition: switching between them is refused."""
        fork = {"schema": "lumen-fork/1", "name": "lab", "repo": "other/lumen3D", "base": VERSION, "releasePubkey": FORK_PUB,
                "marketplace": {"catalog": "https://raw.githubusercontent.com/other/lumen3D/main/m.json", "pubkey": MKT_PUB}}
        (self.tree / "fork.json").write_text(json.dumps(fork), encoding="utf-8")
        (self.tree / "version.json").write_text(json.dumps({"web": VERSION, "edition": "fork_lab", "files": {}}), encoding="utf-8")
        self.touch_edition()
        self.gh.release()
        st, data = self.admin("fork_probe", {"url": "lab/lumen3D"})
        self.assertEqual((st, data.get("error")), (409, "edition_in_use"), data)

    def test_cancel_refused_once_the_new_code_is_in_place(self):
        """A switch whose files are already installed (only the channel was not marked)
        cannot be cancelled: the host would follow a source its code did not come from."""
        self.gh.release()
        st, probe = self.admin("fork_probe", {"url": "lab/lumen3D"})
        doc = uc.make_fork_channel(probe["identity"], uc.default_channel(), "t", False)
        (self.tree / "api" / "update-channel.json").write_text(json.dumps(doc), encoding="utf-8")
        (self.tree / "fork.json").write_text(json.dumps(probe["identity"]), encoding="utf-8")
        (self.tree / "version.json").write_text(json.dumps({"web": VERSION, "edition": "fork_lab", "files": {}}), encoding="utf-8")
        self.touch_edition()
        st, ch = self.admin("update_channel")
        self.assertEqual((ch["pending"], ch["canCancel"]), (True, False), ch)
        st, data = self.admin("channel_cancel", {})
        self.assertEqual((st, data.get("error")), (409, "partial_switch"), data)

    def test_writes_need_a_session(self):
        cookie, self.cookie = self.cookie, None
        st, _, _ = self.call("POST", "/api/admin.php?action=fork_probe", {"url": "lab/lumen3D"})
        self.assertIn(st, (401, 403))
        self.cookie = cookie


class PythonBackend(Cases, unittest.TestCase):
    plugins_url = "/api/plugins"
    has_health = True

    @classmethod
    def setUpClass(cls):
        cls.gh = GitHub()
        cls.tree = Path(tempfile.mkdtemp(prefix="lumen-fork-py-"))
        cls._saved = {k: getattr(dev_server, k) for k in (
            "ROOT", "CRED_FILE", "CHANGELOG_DIR", "MODULES_DIR", "TRUST_FILE", "MKT_SOURCES_FILE", "PLUGIN_SOURCES_FILE",
            "MKT_CACHE_DIR", "DISABLED_PLUGINS_FILE", "CHANNEL_FILE", "EDITION_OVERRIDES_FILE",
            "_GITHUB_API_BASE", "_GITHUB_WEB_BASE", "_start_update")}

    @classmethod
    def tearDownClass(cls):
        for k, v in cls._saved.items():
            setattr(dev_server, k, v)
        dev_server._BRUTE.clear()
        dev_server._EDITION_MEMO.clear()
        cls.gh.stop()
        shutil.rmtree(cls.tree, ignore_errors=True)

    def setUp(self):
        shutil.rmtree(self.tree, ignore_errors=True)
        (self.tree / "api").mkdir(parents=True)
        (self.tree / "changelog").mkdir()
        (self.tree / "changelog" / f"changelog_{VERSION}.md").write_text("x", encoding="utf-8")
        t = self.tree
        for k, v in {"ROOT": t, "CRED_FILE": t / "api" / "admin_credential.json", "CHANGELOG_DIR": t / "changelog",
                     "MODULES_DIR": t / "js" / "modules", "TRUST_FILE": t / "api" / "plugin-trust.json",
                     "MKT_SOURCES_FILE": t / "api" / "marketplace-sources.json",
                     "PLUGIN_SOURCES_FILE": t / "api" / "plugin-sources.json", "MKT_CACHE_DIR": t / "api" / "marketplace-cache",
                     "DISABLED_PLUGINS_FILE": t / "api" / "disabled-plugins.json",
                     "CHANNEL_FILE": t / "api" / "update-channel.json",
                     "EDITION_OVERRIDES_FILE": t / "api" / "plugin-edition-overrides.json",
                     "_GITHUB_API_BASE": self.gh.base, "_GITHUB_WEB_BASE": self.gh.base}.items():
            setattr(dev_server, k, v)
        self.started = []

        def fake_start():
            info = dev_server._update_check()
            self.started.append(info)
            if not info.get("available") or info.get("assetError"):
                return False, 400, {"error": "no_update_available"}
            return True, 200, {"ok": True, "target": info.get("latest")}
        dev_server._start_update = fake_start
        dev_server._write_credential_force("admin", PASSWORD)
        dev_server._BRUTE.clear()
        dev_server._EDITION_MEMO.clear()
        dev_server._FORK_PROBE_CACHE.clear()
        dev_server._PLUGINS_CACHE["entry"] = None
        dev_server._PLUGINS_WALK["entry"] = None
        self.gh.routes.clear()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), dev_server.AdminHandler)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.cookie = self.csrf = None
        self.login()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def touch_plugins(self):
        dev_server._PLUGINS_CACHE["entry"] = None
        dev_server._PLUGINS_WALK["entry"] = None

    def touch_edition(self):
        dev_server._EDITION_MEMO.clear()

    def assert_frozen_refused(self, data):
        info = self.started[-1]
        work = Path(tempfile.mkdtemp(prefix="lumen-fork-dl-"))
        try:
            zip_path = work / "release.zip"
            dev_server._http_download(info["assetUrl"], zip_path)
            verified = dev_server._verify_release_download(info, zip_path)
            staged = dev_server._extract_release(zip_path, work / "tree")
            dev_server._validate_staging(staged, info["latest"], info)
            with self.assertRaises(dev_server._UpdateError) as cm:
                dev_server._check_staged_frozen(staged, info, verified["sums"])
            self.assertEqual(cm.exception.code, "frozen_manifest_false")
        finally:
            shutil.rmtree(work, ignore_errors=True)

    def after_switch_applied(self, rel):
        """The pipeline's own checks, on the real download, then the tree it installs."""
        info = self.started[-1]
        self.assertEqual((info["mode"], info["available"], info["edition"], info["releasePubkey"]),
                         ("switch", True, "fork_lab", FORK_PUB), info)
        work = Path(tempfile.mkdtemp(prefix="lumen-fork-dl-"))
        try:
            zip_path = work / "release.zip"
            dev_server._http_download(info["assetUrl"], zip_path)
            verified = dev_server._verify_release_download(info, zip_path)
            staged = dev_server._extract_release(zip_path, work / "tree")
            dev_server._validate_staging(staged, info["latest"], info)
            dev_server._check_staged_frozen(staged, info, verified["sums"])
            # A release signed by anyone else is refused with the fork key.
            with self.assertRaises(dev_server._UpdateError):
                dev_server._verify_release_download({**info, "releasePubkey": "c" * 64}, zip_path)
            # What the supervisor does once the new tree is proven live.
            for name in ("fork.json", "version.json"):
                shutil.copy(staged / name, self.tree / name)
            (self.tree / "old-only.txt").unlink()
            dev_server._channel_mark_installed(self.tree, {"tag": info["latest"], "zip": verified["zip"],
                                                           "edition": info["edition"], "repo": info["repo"]})
        finally:
            shutil.rmtree(work, ignore_errors=True)
        dev_server._EDITION_MEMO.clear()
        self.touch_plugins()


@unittest.skipUnless(_php_flags() is not None, "SKIP: php with ext-zip, ext-sodium and ext-curl is not available")
class PhpBackend(Cases, unittest.TestCase):
    plugins_url = "/api/plugins.php"
    has_health = False

    @classmethod
    def setUpClass(cls):
        cls.flags = _php_flags()
        cls.gh = GitHub()

    @classmethod
    def tearDownClass(cls):
        cls.gh.stop()

    def setUp(self):
        self.tree = Path(tempfile.mkdtemp(prefix="lumen-fork-php-"))
        (self.tree / "api").mkdir()
        for f in (ROOT / "api").iterdir():
            if f.is_file() and f.suffix in (".php", ".pem"):
                shutil.copy(f, self.tree / "api" / f.name)
        shutil.copy(ROOT / "router.php", self.tree / "router.php")
        (self.tree / "changelog").mkdir()
        (self.tree / "changelog" / f"changelog_{VERSION}.md").write_text("x", encoding="utf-8")
        (self.tree / "api" / "admin_credential.json").write_text(
            json.dumps(dev_server._credential_record("admin", PASSWORD)), encoding="utf-8")
        self.gh.routes.clear()
        self.port = _free_port()
        env = {**os.environ, "LUMEN_GITHUB_API_BASE": self.gh.base, "LUMEN_GITHUB_WEB_BASE": self.gh.base}
        self.proc = subprocess.Popen([PHP, *self.flags, "-d", "display_errors=0", "-S", f"127.0.0.1:{self.port}", "router.php"],
                                     cwd=str(self.tree), env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(200):
            try:
                socket.create_connection(("127.0.0.1", self.port), timeout=0.2).close()
                break
            except OSError:
                time.sleep(0.05)
        self.cookie = self.csrf = None
        self.login()

    def tearDown(self):
        self.proc.terminate()
        self.proc.wait(timeout=10)
        shutil.rmtree(self.tree, ignore_errors=True)

    def touch_plugins(self):
        pass

    def touch_edition(self):
        pass

    def assert_frozen_refused(self, data):
        self.assertFalse(data["updateStarted"], data)
        self.assertEqual(data["update"].get("error"), "frozen_manifest_false", data)
        self.assertEqual(data["update"].get("units"), ["js/core/plugin-registry.js"])

    def after_switch_applied(self, rel):
        self.assertTrue((self.tree / "fork.json").is_file(), "the fork's identity was installed")
        vj = json.loads((self.tree / "version.json").read_text(encoding="utf-8"))
        self.assertEqual(vj["edition"], "fork_lab")
        self.assertEqual((self.tree / "css" / "fork.css").read_text(encoding="utf-8"), "v1")
        self.assertFalse((self.tree / "old-only.txt").exists(), "a file only the previous release shipped is removed")
        self.assertFalse((self.tree / "dev_server.py").exists(), "Python files are never written on a PHP host")
        self.assertFalse((self.tree / "api" / ".update-partial.json").exists(), "the marker goes once the copy completed")

    def test_interrupted_copy_is_finished_by_the_retry(self):
        """A copy interrupted after version.json was replaced: the retry still removes
        what the first release shipped (kept in the marker), and until then the switch
        cannot be cancelled."""
        (self.tree / "old-only.txt").write_text("shipped by the previous release", encoding="utf-8")
        (self.tree / "version.json").write_text(json.dumps({"web": VERSION, "edition": "official", "files": {}}), encoding="utf-8")
        (self.tree / "api" / ".update-partial.json").write_text(json.dumps(
            {"target": VERSION, "edition": "fork_lab", "prevFiles": ["old-only.txt", "api/admin_credential.json", "../x"]}), encoding="utf-8")
        self.gh.release()
        st, probe = self.admin("fork_probe", {"url": "lab/lumen3D"})
        doc = uc.make_fork_channel(probe["identity"], uc.default_channel(), "t", False)
        (self.tree / "api" / "update-channel.json").write_text(json.dumps(doc), encoding="utf-8")
        st, data = self.admin("channel_cancel", {})
        self.assertEqual((st, data.get("error")), (409, "partial_switch"), data)
        st, data = self.admin("update_apply", {})
        self.assertEqual(st, 200, data)
        self.assertFalse((self.tree / "old-only.txt").exists())
        self.assertTrue((self.tree / "api" / "admin_credential.json").exists(), "a protected path is never removed")
        self.assertFalse((self.tree / "api" / ".update-partial.json").exists())
        self.assertEqual(self.channel_doc()["pending"], False)


if __name__ == "__main__":
    unittest.main()
