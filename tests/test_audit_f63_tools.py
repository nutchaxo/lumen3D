"""Release / publish / convert helpers refuse the inputs that used to be accepted silently.

Run: python tests/test_audit_f63_tools.py
"""
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

import make_release as mr  # noqa: E402
import publish_plugin as pp  # noqa: E402


class MakeRelease(unittest.TestCase):
    def run_main(self, *argv):
        err = io.StringIO()
        with mock.patch.object(sys, "argv", ["make_release.py", *argv]), \
                redirect_stderr(err), redirect_stdout(io.StringIO()):
            return mr.main(), err.getvalue()

    def test_malformed_version(self):
        code, _ = self.run_main("--version", "1.2", "--dry-run", "--allow-branch", "--allow-dirty")
        self.assertEqual(code, 1)

    def test_older_version_refused(self):
        newest = mr.latest_version()
        older = sorted(f.name for f in mr.CHANGELOG_DIR.glob("changelog_*.md"))[0][len("changelog_"):-3]
        if older == newest:
            self.skipTest("a single changelog")
        code, _ = self.run_main("--version", older, "--dry-run", "--allow-branch", "--allow-dirty", "--yes")
        self.assertEqual(code, 1)

    def test_local_tag_on_another_commit_refused(self):
        newest = mr.latest_version()

        def fake_git(*args):
            if args[:1] == ("rev-parse",) and args[-1] == "HEAD":
                return "aaa"
            if args[:1] == ("rev-parse",):
                return "bbb"
            return "main" if "--abbrev-ref" in args else ""
        with mock.patch.object(mr, "tag_exists", return_value=True), mock.patch.object(mr, "git_out", fake_git):
            code, err = self.run_main("--version", newest, "--dry-run", "--allow-branch", "--allow-dirty", "--yes")
        self.assertEqual(code, 1)
        self.assertIn("another commit", err)


class PublishCatalog(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen-pub-"))
        self.cat = self.tmp / "marketplace-catalog.json"
        self.p = mock.patch.multiple(pp, CATALOG=self.cat, CATALOG_SIG=self.tmp / "c.sig")
        self.p.start()

    def tearDown(self):
        self.p.stop()

    def test_conflict_markers_refused_and_untouched(self):
        body = "<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> x\n"
        self.cat.write_text(body, encoding="utf-8")
        with self.assertRaises(SystemExit):
            pp._load_catalog()
        with self.assertRaises(SystemExit):
            pp._published_catalog()
        self.assertEqual(self.cat.read_text(encoding="utf-8"), body)

    def test_absent_catalog_starts_empty(self):
        self.assertEqual(pp._load_catalog(), {"version": 1, "plugins": []})
        self.assertEqual(pp._published_catalog(), {})

    def test_valid_catalog_loads(self):
        self.cat.write_text(json.dumps({"version": 1, "serial": 3, "plugins": []}), encoding="utf-8")
        self.assertEqual(pp._load_catalog()["serial"], 3)

    def test_edited_catalog_fails_signature(self):
        seed = bytes(range(32))
        cat = {"version": 1, "plugins": [{"id": "a", "placement": "tools"}]}
        pp._write_signed_catalog(cat, seed)
        self.assertEqual(pp._load_catalog(seed)["serial"], 1)
        self.cat.write_bytes(self.cat.read_bytes().replace(b'"a"', b'"z"'))
        with self.assertRaises(SystemExit):
            pp._load_catalog(seed)
        self.assertEqual(pp._load_catalog()["plugins"][0]["id"], "z")

    def test_none_placement_entry_sorts(self):
        cat = {"version": 1, "plugins": [{"id": "b", "placement": None}, {"id": "a", "placement": "tools"}]}
        with mock.patch.object(pp, "_published_catalog", return_value={}):
            self.assertTrue(pp._write_signed_catalog(cat, bytes(range(32))))
        self.assertEqual([e["id"] for e in cat["plugins"]], ["b", "a"])

    def test_entry_uses_folder_placement(self):
        e = pp._entry({"id": "x"}, {"version": "1.0.0", "zip": "x.zip", "sha256": "0"}, True, "tools")
        self.assertEqual(e["placement"], "tools")


if __name__ == "__main__":
    unittest.main(verbosity=2)
