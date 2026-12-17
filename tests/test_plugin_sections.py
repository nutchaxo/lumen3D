"""The Description block of a plugin (plugin.json `sections`): the Python cleaner agrees
with the shared vector, and the PHP twin agrees with the same vector (run through php when
it is installed). Twin: tests/test_plugin_sections_php.php."""
import json
import os
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))
import dev_server  # noqa: E402

VECTOR = json.loads((REPO / "tests" / "plugin-sections-vector.json").read_text(encoding="utf-8"))


class SectionsTest(unittest.TestCase):
    def test_python_agrees_with_the_vector(self):
        for c in VECTOR["cases"]:
            with self.subTest(c["name"]):
                self.assertEqual(dev_server._plugin_sections_clean(c["raw"], c["n"]), c["out"])

    def test_picture_entries(self):
        rel = dev_server._plugin_picture_rel
        self.assertEqual(rel("assets/a.png"), "assets/a.png")
        self.assertEqual(rel({"path": "a.webp", "caption": "x"}), "a.webp")
        for bad in ("../a.png", "/a.png", "a.svg", "a.png/..", "", None, 3, {"caption": "x"}, {"path": "a.exe"}):
            self.assertIsNone(rel(bad), bad)

    def test_php_agrees_with_the_vector(self):
        php = shutil.which("php") or os.environ.get("PHP") or (r"C:\php-portable\php.exe" if os.name == "nt" else None)
        if not php or not Path(php).exists() and not shutil.which(php):
            print("SKIP php is not installed")
            return
        r = subprocess.run([php, str(REPO / "tests" / "test_plugin_sections_php.php")], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
