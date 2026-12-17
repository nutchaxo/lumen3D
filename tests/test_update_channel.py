"""Update channel, edition and frozen core (web 1.98.0) — the Python twin.

* update_channel.py against the shared vectors (tests/edition-vector.json,
  tests/fork-doc-vector.json), like the JS (tests/test_edition_gate.js) and PHP
  (tests/test_edition_gate.php) twins;
* frozen regions: parsing rules, every unit of FROZEN_SPEC present in this tree,
  the diff decided by the OFFICIAL list of units;
* dev_server: installed edition, identity hash (same canonical JSON as PHP), staged
  tree checks of a switch, fork asset URLs, the plugin gate with operator overrides;
* tools/check_fork_contract.py on the official tree and against a manifest;
* tools/publish_plugin.py edition rule.

Run: python tests/test_update_channel.py
"""
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import update_channel as uc  # noqa: E402
import dev_server  # noqa: E402

K, M = "a" * 64, "b" * 64
FORK = {"schema": "lumen-fork/1", "name": "monlab", "repo": "lab-owner/lumen3D", "base": "1.98.0",
        "releasePubkey": K, "marketplace": {
            "catalog": "https://raw.githubusercontent.com/lab-owner/lumen3D/main/marketplace/marketplace-catalog.json",
            "pubkey": M}}


class Vectors(unittest.TestCase):
    def test_edition_vector(self):
        v = json.loads((ROOT / "tests" / "edition-vector.json").read_text(encoding="utf-8"))
        for c in v["cases"]:
            ok, reason = uc.edition_ok(c["platform"], c["plugin"], c["forced"])
            self.assertEqual(ok, c["expect"], f"{c['why']}: {reason}")

    def test_fork_doc_vector(self):
        v = json.loads((ROOT / "tests" / "fork-doc-vector.json").read_text(encoding="utf-8"))
        for c in v["docs"]:
            self.assertEqual(uc.fork_doc_problem(c["doc"]), c["expect"], c["why"])
        for c in v["repos"]:
            self.assertEqual(uc.parse_repo(c["in"]), c["expect"], c["in"])

    def test_display_version(self):
        self.assertEqual(uc.display_version("1.98.0", "official"), "1.98.0")
        self.assertEqual(uc.display_version("1.98.0", "fork_monlab"), "1.98.0-fork_monlab")
        self.assertIsNone(uc.display_version(None, "fork_x"))


class Channel(unittest.TestCase):
    def test_switch_documents(self):
        ch = uc.make_fork_channel(FORK, uc.default_channel(), "2026-12-17T10:00:00", True)
        self.assertIsNone(uc.channel_problem(ch))
        self.assertTrue(ch["pending"])
        self.assertEqual(ch["previous"]["channel"], "official")
        back = uc.make_official_channel(ch, "2026-12-17T11:00:00")
        self.assertEqual(back["previous"]["channel"], "fork")
        self.assertNotIn("previous", back["previous"], "one level of previous, never a chain")
        self.assertFalse(back["previous"]["pending"])
        self.assertEqual(uc.expected_edition(ch), "fork_monlab")
        self.assertEqual(uc.expected_edition(back), "official")

    def test_load_channel_falls_back_to_official(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "update-channel.json"
            self.assertEqual(uc.load_channel(p)["channel"], "official")
            p.write_text('{"schema": "lumen-update-channel/1", "channel": "fork", "fork": {"name": "x"}}', encoding="utf-8")
            self.assertEqual(uc.load_channel(p)["channel"], "official", "a damaged fork channel is not followed")

    def test_identity(self):
        self.assertTrue(uc.same_identity(FORK, {**FORK, "base": "1.99.0"}), "base may move")
        self.assertFalse(uc.same_identity(FORK, {**FORK, "releasePubkey": "e" * 64}))
        self.assertFalse(uc.same_identity(FORK, {**FORK, "name": "other"}))
        self.assertEqual(uc.key_fingerprint("ab" * 32), "abab abab abab abab abab abab abab abab")

    def test_override(self):
        row = {"hash": "c" * 64, "platformEdition": "fork_x"}
        self.assertTrue(uc.override_valid(row, "fork_x", "c" * 64))
        self.assertFalse(uc.override_valid(row, "fork_x", "d" * 64))
        self.assertFalse(uc.override_valid(row, "official", "c" * 64))
        self.assertFalse(uc.override_valid(row, "fork_x", None))


class Frozen(unittest.TestCase):
    def test_regions(self):
        text = "\n".join(["x", "# LUMEN-FROZEN-BEGIN a", "one", "two", "# LUMEN-FROZEN-END a",
                          "// LUMEN-FROZEN-BEGIN b", "never closed",
                          "/* LUMEN-FROZEN-END c */",
                          "# LUMEN-FROZEN-BEGIN d", "# LUMEN-FROZEN-BEGIN d", "# LUMEN-FROZEN-END d"])
        r = uc.frozen_regions(text)
        self.assertEqual(r, {"a": "one\ntwo"}, "unclosed, unopened and doubly-opened regions are left out")

    def test_every_unit_of_this_tree_exists(self):
        units = uc.frozen_units(ROOT)
        self.assertEqual([u for u, h in units.items() if h is None], [])
        expected = len(uc.FROZEN_SPEC["files"]) + sum(len(v) for v in uc.FROZEN_SPEC["regions"].values())
        self.assertEqual(len(units), expected)

    def test_line_endings_do_not_count(self):
        with tempfile.TemporaryDirectory() as d:
            a, b = Path(d) / "a", Path(d) / "b"
            for base, eol in ((a, b"\n"), (b, b"\r\n")):
                (base / "api").mkdir(parents=True)
                (base / "ed25519_pure.py").write_bytes(eol.join([b"x", b"y"]))
                (base / "dev_server.py").write_bytes(eol.join([b"# LUMEN-FROZEN-BEGIN csp", b"z", b"# LUMEN-FROZEN-END csp"]))
            spec = {"files": ["ed25519_pure.py"], "regions": {"dev_server.py": ["csp"]}}
            self.assertEqual(uc.frozen_units(a, spec), uc.frozen_units(b, spec))

    def test_diff_uses_the_official_list(self):
        off = {"units": {"a": "1" * 64, "b": "2" * 64, "c": "3" * 64, "d": None}}
        fork = {"units": {"a": "1" * 64, "b": "9" * 64, "e": "4" * 64}}
        d = uc.frozen_diff(off, fork)
        self.assertEqual((d["modified"], d["missing"], d["clean"]), (["b"], ["c"], False))
        self.assertTrue(uc.frozen_diff(off, off)["clean"])

    def test_contract_tool_on_the_official_tree(self):
        r = subprocess.run([sys.executable, str(ROOT / "tools" / "check_fork_contract.py")],
                           capture_output=True, text=True, cwd=str(ROOT))
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("Contract kept", r.stdout)
        with tempfile.TemporaryDirectory() as d:
            ref = uc.frozen_manifest(ROOT, "1.98.0", "official")
            ref["units"]["js/core/compat.js"] = "0" * 64
            p = Path(d) / "ref.json"
            p.write_text(json.dumps(ref), encoding="utf-8")
            r = subprocess.run([sys.executable, str(ROOT / "tools" / "check_fork_contract.py"), "--against", str(p), "--json"],
                               capture_output=True, text=True, cwd=str(ROOT))
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertEqual(json.loads(r.stdout)["modified"], ["js/core/compat.js"])


class DevServer(unittest.TestCase):
    def setUp(self):
        self.tree = Path(tempfile.mkdtemp(prefix="lumen-chan-"))
        (self.tree / "api").mkdir()
        self._saved = {k: getattr(dev_server, k) for k in ("ROOT", "CHANNEL_FILE", "EDITION_OVERRIDES_FILE", "CHANGELOG_DIR")}
        dev_server.ROOT = self.tree
        dev_server.CHANNEL_FILE = self.tree / "api" / "update-channel.json"
        dev_server.EDITION_OVERRIDES_FILE = self.tree / "api" / "plugin-edition-overrides.json"
        dev_server.CHANGELOG_DIR = self.tree / "changelog"
        dev_server._EDITION_MEMO.clear()

    def tearDown(self):
        for k, v in self._saved.items():
            setattr(dev_server, k, v)
        dev_server._EDITION_MEMO.clear()
        shutil.rmtree(self.tree, ignore_errors=True)

    def test_installed_edition_and_source(self):
        self.assertEqual(dev_server._installed_edition(), "official")
        src = dev_server._update_source()
        self.assertEqual((src["channel"], src["repo"], src["pubkey"]),
                         ("official", dev_server.GITHUB_REPO, dev_server._RELEASE_PUBKEY_HEX))
        (self.tree / "fork.json").write_text(json.dumps(FORK), encoding="utf-8")
        self.assertEqual(dev_server._installed_edition(), "fork_monlab", "a fork's checkout")
        self.assertEqual(dev_server._update_source()["repo"], "lab-owner/lumen3D")
        self.assertEqual(dev_server._mkt_pubkey(), M)
        (self.tree / "version.json").write_text(json.dumps({"web": "1.98.0", "edition": "official"}), encoding="utf-8")
        self.assertEqual(dev_server._installed_edition(), "official", "version.json wins")
        # The channel decides where updates come from; the marketplace follows the installed code.
        doc = uc.make_fork_channel(FORK, uc.default_channel(), "t", False)
        dev_server.CHANNEL_FILE.write_text(json.dumps(doc), encoding="utf-8")
        src = dev_server._update_source()
        self.assertEqual((src["channel"], src["pending"], src["pubkey"]), ("fork", True, K))
        self.assertEqual(dev_server._mkt_catalog_url(), dev_server._MARKETPLACE_CATALOG_URL)

    def test_identity_hash_matches_php(self):
        want = hashlib.sha256(json.dumps(uc.fork_identity(FORK), sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        self.assertEqual(dev_server._identity_hash(FORK), want)
        # the PHP twin hashes the very same text (tests/test_edition_gate.php)
        self.assertIn('"repo":"lab-owner/lumen3D"', json.dumps(uc.fork_identity(FORK), sort_keys=True, separators=(",", ":")))

    def test_staged_tree_of_a_switch(self):
        staging = self.tree / "staging"
        staging.mkdir()
        info_fork = {"edition": "fork_monlab", "fork": FORK}
        self.assertEqual(dev_server._staged_edition_problem(staging, info_fork), "fork_identity_missing")
        (staging / "fork.json").write_text(json.dumps({**FORK, "releasePubkey": "e" * 64}), encoding="utf-8")
        self.assertEqual(dev_server._staged_edition_problem(staging, info_fork), "fork_identity_changed")
        (staging / "fork.json").write_text(json.dumps({**FORK, "base": "1.99.0"}), encoding="utf-8")
        (staging / "version.json").write_text(json.dumps({"web": "1.98.0", "edition": "official"}), encoding="utf-8")
        self.assertEqual(dev_server._staged_edition_problem(staging, info_fork), "edition_mismatch")
        (staging / "version.json").write_text(json.dumps({"web": "1.98.0", "edition": "fork_monlab"}), encoding="utf-8")
        self.assertIsNone(dev_server._staged_edition_problem(staging, info_fork))
        info_off = {"edition": "official"}
        self.assertEqual(dev_server._staged_edition_problem(staging, info_off), "unexpected_fork_identity")
        (staging / "fork.json").unlink()
        self.assertEqual(dev_server._staged_edition_problem(staging, info_off), "edition_mismatch")
        (staging / "version.json").write_text(json.dumps({"web": "1.97.0"}), encoding="utf-8")
        self.assertIsNone(dev_server._staged_edition_problem(staging, info_off), "a release before 1.98.0 is official")

    def test_fork_assets_must_come_from_the_fork(self):
        ok = dev_server._release_asset_ok
        base = dev_server._GITHUB_WEB_BASE
        self.assertTrue(ok(f"{base}/lab-owner/lumen3D/releases/download/v1.98.0/x.zip", "lab-owner/lumen3D", "fork"))
        self.assertTrue(ok(f"{base}/LAB-OWNER/LUMEN3D/releases/download/v1/x", "lab-owner/lumen3D", "fork"))
        self.assertFalse(ok(f"{base}/other/lumen3D/releases/download/v1/x", "lab-owner/lumen3D", "fork"))
        self.assertFalse(ok("https://evil.example/x.zip", "lab-owner/lumen3D", "fork"))
        self.assertFalse(ok(f"{base}/lab-owner/lumen3D/releases/download/../../other/x", "lab-owner/lumen3D", "fork"))
        self.assertTrue(ok("https://anything", "x/y", "official"), "the official channel keeps its own rules")

    def test_plugin_gate_with_overrides(self):
        meta = {"id": "t", "platformCompat": ">=1.0.0"}
        g = dev_server._plugin_compat(meta, "tools/t", "c" * 64, "1.98.0", "fork_monlab", {})
        self.assertEqual((g["compat"], g["versionOk"], g["editionOk"], g["editionForced"]), (False, True, False, False))
        rows = {"tools/t": {"hash": "c" * 64, "platformEdition": "fork_monlab"}}
        g = dev_server._plugin_compat(meta, "tools/t", "c" * 64, "1.98.0", "fork_monlab", rows)
        self.assertEqual((g["compat"], g["editionForced"]), (True, True))
        g = dev_server._plugin_compat(meta, "tools/t", "d" * 64, "1.98.0", "fork_monlab", rows)
        self.assertFalse(g["compat"], "another content is not forced")
        g = dev_server._plugin_compat({**meta, "platformCompat": ">=9.0.0"}, "tools/t", "c" * 64, "1.98.0", "fork_monlab", rows)
        self.assertFalse(g["compat"], "forcing the edition never lifts the version gate")
        g = dev_server._plugin_compat({**meta, "edition": "fork_monlab"}, "tools/t", None, "1.98.0", "fork_monlab", {})
        self.assertTrue(g["compat"])

    def test_channel_marked_installed(self):
        doc = uc.make_fork_channel(FORK, uc.default_channel(), "t", False)
        dev_server.CHANNEL_FILE.write_text(json.dumps(doc), encoding="utf-8")
        dev_server._channel_mark_installed(self.tree, {"tag": "1.98.0", "sums": "f" * 64, "edition": "official", "repo": "x/y"})
        self.assertTrue(json.loads(dev_server.CHANNEL_FILE.read_text(encoding="utf-8"))["pending"], "another edition is not this switch")
        dev_server._channel_mark_installed(self.tree, {"tag": "1.98.0", "sums": "f" * 64, "edition": "fork_monlab", "repo": "LAB-OWNER/lumen3D"})
        done = json.loads(dev_server.CHANNEL_FILE.read_text(encoding="utf-8"))
        self.assertEqual((done["pending"], done["installedTag"], done["installedSums"]), (False, "1.98.0", "f" * 64))
        self.assertNotIn("previous", done)

    def test_state_files_are_protected(self):
        for rel in ("api/update-channel.json", "api/plugin-edition-overrides.json"):
            self.assertTrue(dev_server._is_protected_rel(rel), rel)


class PublishRule(unittest.TestCase):
    def test_edition_rule(self):
        sys.path.insert(0, str(ROOT / "tools"))
        import publish_plugin as pp
        self.assertIsNone(pp.edition_problem(None, "official"))
        self.assertIsNone(pp.edition_problem("official", "official"))
        self.assertIn("catalog", pp.edition_problem("fork_monlab", "official"))
        self.assertIn('"edition": "fork_monlab"', pp.edition_problem(None, "fork_monlab"))
        self.assertIsNone(pp.edition_problem("fork_monlab", "fork_monlab"))
        self.assertIn("not", pp.edition_problem("Fork", "official"))


if __name__ == "__main__":
    unittest.main()
