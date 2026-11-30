"""Bulk read of every page document (site.php get_pages twin): the Python helper
returns each page with its private draft, and the PHP twin returns the same set."""
import json, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import dev_server as ds


class BulkPages(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self._orig = {k: getattr(ds, k) for k in ("CONFIG_DIR", "CONFIG_DEFAULTS_DIR", "PAGE_DRAFTS_DIR")}
        ds.CONFIG_DIR = self.tmp / "config"
        ds.CONFIG_DEFAULTS_DIR = ds.CONFIG_DIR / "defaults" / "neutral"
        ds.PAGE_DRAFTS_DIR = self.tmp / "drafts"
        (ds.CONFIG_DIR / "pages").mkdir(parents=True)
        (ds.CONFIG_DEFAULTS_DIR / "pages").mkdir(parents=True)
        (ds.PAGE_DRAFTS_DIR).mkdir(parents=True)
        (ds.CONFIG_DIR / "pages" / "a.json").write_text('{"title":"A"}', encoding="utf-8")
        (ds.CONFIG_DIR / "pages" / "Bad Name.json").write_text('{}', encoding="utf-8")
        (ds.CONFIG_DEFAULTS_DIR / "pages" / "home.json").write_text('{"title":"H"}', encoding="utf-8")
        (ds.PAGE_DRAFTS_DIR / "a.json").write_text('{"sections":[]}', encoding="utf-8")

    def tearDown(self):
        for k, v in self._orig.items():
            setattr(ds, k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_python(self):
        out = ds._load_all_site_pages()
        self.assertEqual(sorted(out), ["a", "home"])
        self.assertEqual(out["a"]["draft"], {"sections": []})
        self.assertEqual(out["home"]["title"], "H")

    def test_php_twin(self):
        php = shutil.which("php") or "C:/php-portable/php.exe"
        if not Path(php).exists() and not shutil.which("php"):
            self.skipTest("SKIP php not available")
        code = (
            "define('LUMEN_PRIVATE_DIR',%r);define('LUMEN_CONFIG_DIR',%r);"
            "define('LUMEN_PAGE_DRAFTS_DIR',%r);define('LUMEN_SITE_LIB',true);"
            "require %r;echo json_encode(site_load_all_pages());"
        ) % (str(self.tmp).replace("\\", "/"), str(ds.CONFIG_DIR).replace("\\", "/"),
             str(ds.PAGE_DRAFTS_DIR).replace("\\", "/"), str(ROOT / "api" / "site.php").replace("\\", "/"))
        r = subprocess.run([php, "-r", code], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        got = json.loads(r.stdout)
        self.assertEqual(sorted(got), ["a", "home"])
        self.assertEqual(got["a"]["draft"], {"sections": []})


if __name__ == "__main__":
    unittest.main()
