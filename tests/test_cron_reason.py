"""The reason the public background address gives for a failure never names a server folder.

Both twins — api/migrations-cron.php lumen_cron_redact and dev_server._cron_redact — run the
shared vector tests/cron-reason-vector.json and must give its `out` for every `in`: folder
lists PHP adds (include_path, open_basedir), the known folders in every spelling (/ or \\,
the doubled \\ of a Python repr, the \\/ of JSON, any case), and other absolute paths, quoted
(spaces allowed) or not, cut to their file name; dataset ids and plain words untouched.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import dev_server  # noqa: E402

VECTOR = json.loads((ROOT / "tests" / "cron-reason-vector.json").read_text(encoding="utf-8"))


def _php():
    for c in (os.environ.get("PHP"), shutil.which("php"), "C:/php-portable/php.exe"):
        if c and Path(c).is_file() or (c and shutil.which(c)):
            return c
    return None


PHP = _php()


class CronReason(unittest.TestCase):
    def test_python_twin(self):
        for case in VECTOR["cases"]:
            with self.subTest(text=case["in"]):
                self.assertEqual(dev_server._cron_redact(case["in"], VECTOR["roots"]), case["out"])

    @unittest.skipIf(PHP is None, "php not found")
    def test_php_twin(self):
        with tempfile.TemporaryDirectory() as tmp:
            script = Path(tmp) / "redact.php"
            script.write_text("<?php\ndefine('LUMEN_CRON_REASON_ONLY', true);\nrequire " + repr(str(ROOT / "api" / "migrations-cron.php").replace("\\", "/"))
                              + ";\n$v = json_decode(file_get_contents($argv[1]), true);\n$out = [];\n"
                              "foreach ($v['cases'] as $c) $out[] = lumen_cron_redact($c['in'], $v['roots']);\n"
                              "echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);\n", encoding="utf-8")
            r = subprocess.run([PHP, str(script), str(ROOT / "tests" / "cron-reason-vector.json")], capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            got = json.loads(r.stdout)
        for case, out in zip(VECTOR["cases"], got):
            with self.subTest(text=case["in"]):
                self.assertEqual(out, case["out"])

    @unittest.skipIf(PHP is None, "php not found")
    def test_php_cuts_never_split_a_character(self):
        """A reason cut at its length limit stays UTF-8, whatever byte the limit falls on: a
        split character would make the JSON answer empty."""
        with tempfile.TemporaryDirectory() as tmp:
            script = Path(tmp) / "cut.php"
            script.write_text("<?php\ndefine('LUMEN_CRON_REASON_ONLY', true);\nrequire " + repr(str(ROOT / "api" / "migrations-cron.php").replace("\\", "/"))
                              + ";\n$ok = 0;\nforeach (range(0, 3) as $pad) {\n"
                              "  $r = lumen_cron_reason('RuntimeException: ' . str_repeat('x', $pad) . str_repeat(\"\\xC3\\xA9\", 400), '/a/b/x.php', 7);\n"
                              "  if (preg_match('//u', $r) && json_encode(['reason' => $r]) !== false) $ok++;\n}\necho $ok;\n", encoding="utf-8")
            r = subprocess.run([PHP, str(script)], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.stdout.strip(), "4", r.stdout + r.stderr)

    def test_linear_on_hostile_text(self):
        """No pattern backtracks out of hand: a 2000-character text shaped against each one is
        redacted at once (the Python twin holds the interpreter while it matches)."""
        import time
        for text in ("'/" * 1000, "'/" * 998 + "/" + "x" * 10, '"/' * 1000, "/a " * 666, "C:" + "\\a b" * 600, "'" + "/x'y" * 500):
            t0 = time.time()
            dev_server._cron_redact(text, VECTOR["roots"])
            self.assertLess(time.time() - t0, 1.0, text[:20])

    def test_this_servers_folders_never_leave(self):
        """The real roots of this checkout, in each spelling, are cut by the Python twin."""
        base = str(ROOT)
        for text in (f"open {base}{os.sep}api{os.sep}x.json failed", repr(f"{base}{os.sep}uploads{os.sep}y.bin"),
                     base.replace("\\", "/") + "/config/z.json", json.dumps(base + "/a.txt")):
            with self.subTest(text=text):
                self.assertNotIn(ROOT.name, dev_server._cron_redact(text))


if __name__ == "__main__":
    unittest.main(verbosity=2)
