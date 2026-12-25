"""PHP functions a host disables no longer stop a request (api/_host_functions.php).

Since PHP 8 a function listed in `disable_functions` does not exist: calling it throws an Error
that @ does not silence (bemine disables link(): every format-5 finalize died at its last step).
Run with every function of the list disabled, PHP must find for each one a stand-in that
REFUSES (false / nothing done) — except ini_get(), which still answers the real value (a false
limit reads as "unlimited") — and lumen_host_disabled() must name them, so the URL safety check
refuses instead of checking one address family. Run with nothing disabled, no stand-in may
shadow a real function. install.php runs alone: it guards its own calls (cURL only with
curl_exec, chmod, ini_get, getenv).
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

LISTED = ["link", "symlink", "chmod", "tempnam", "disk_free_space", "disk_total_space", "set_time_limit", "ini_set",
          "ini_get", "ignore_user_abort", "getenv", "error_log", "gethostbynamel", "dns_get_record", "curl_exec"]


def _php():
    for c in (os.environ.get("PHP"), shutil.which("php"), "C:/php-portable/php.exe"):
        if c and (Path(c).is_file() or shutil.which(c)):
            return c
    return None


PHP = _php()
EXT = ["-d", "extension_dir=C:/php-portable/ext", "-d", "extension=curl"] if PHP and PHP.startswith("C:/php-portable") else []

PROBE = r"""<?php
require __ROOT__ . '/api/_bootstrap.php';
require __ROOT__ . '/api/_admin_lib.php';
$out = ['php' => PHP_VERSION_ID, 'disabled' => LUMEN_HOST_DISABLED, 'calls' => []];
$calls = [
    'link' => function () { return link(__FILE__, sys_get_temp_dir() . '/lumen-hf-' . getmypid()); },
    'symlink' => function () { return symlink(__FILE__, sys_get_temp_dir() . '/lumen-hf-s-' . getmypid()); },
    'chmod' => function () { return chmod(__FILE__, 0644); },
    'tempnam' => function () { $t = tempnam(sys_get_temp_dir(), 'lhf'); if (is_string($t)) @unlink($t); return $t === false ? false : 'path'; },
    'disk_free_space' => function () { return disk_free_space(__DIR__) === false ? false : 'n'; },
    'disk_total_space' => function () { return disk_total_space(__DIR__) === false ? false : 'n'; },
    'set_time_limit' => function () { return set_time_limit(30); },
    'ini_set' => function () { return ini_set('precision', '14'); },
    'ini_get' => function () { return ini_get('memory_limit'); },
    'ignore_user_abort' => function () { return ignore_user_abort(true); },
    'getenv' => function () { return getenv('LUMEN_HF_PROBE'); },
    'error_log' => function () { return error_log('lumen host functions probe', 3, sys_get_temp_dir() . '/lumen-hf-' . getmypid() . '.log'); },
    'gethostbynamel' => function () { return gethostbynamel('localhost') === false ? false : 'list'; },
    'dns_get_record' => function () { return dns_get_record('localhost', DNS_A) === false ? false : 'list'; },
    'curl_exec' => function () { if (!function_exists('curl_init')) return 'no-curl'; $c = curl_init('http://127.0.0.1:9/'); curl_setopt($c, CURLOPT_TIMEOUT, 1); curl_setopt($c, CURLOPT_RETURNTRANSFER, true); return curl_exec($c) === false ? false : 'body'; },
];
foreach ($calls as $fn => $call) {
    try { $out['calls'][$fn] = ['ok' => true, 'value' => $call()]; }
    catch (Throwable $e) { $out['calls'][$fn] = ['ok' => false, 'error' => get_class($e) . ': ' . $e->getMessage()]; }
}
$out['internal'] = [];
foreach (['link', 'symlink', 'chmod', 'tempnam', 'disk_free_space', 'disk_total_space', 'set_time_limit', 'ini_set', 'ini_get',
          'ignore_user_abort', 'getenv', 'error_log', 'gethostbynamel', 'dns_get_record', 'curl_exec'] as $fn) {
    $out['internal'][$fn] = function_exists($fn) ? (new ReflectionFunction($fn))->isInternal() : null;
}
$out['urlCheck'] = mkt_url_problem('https://github.com/x');
define('LUMEN_INSTALL_LIB', true);
require __ROOT__ . '/install.php';
$out['install'] = ['curl' => curl_usable(), 'ini' => ini_value('memory_limit'), 'chmod' => try_chmod(__FILE__, 0644), 'mode' => mode_override('LUMEN_HF_NONE')];
echo json_encode($out);
"""


@unittest.skipIf(PHP is None, "php not found")
class HostFunctions(unittest.TestCase):
    def run_probe(self, disabled):
        with tempfile.TemporaryDirectory() as tmp:
            script = Path(tmp) / "probe.php"
            script.write_text(PROBE.replace("__ROOT__", repr(str(ROOT).replace("\\", "/"))), encoding="utf-8")
            cmd = [PHP, *EXT, "-d", "memory_limit=96M", "-d", "display_errors=stderr"]
            if disabled:
                cmd += ["-d", "disable_functions=" + ",".join(disabled)]
            r = subprocess.run([*cmd, str(script)], capture_output=True, text=True, timeout=120)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            return json.loads(r.stdout[r.stdout.index("{"):])

    def test_every_disabled_function_refuses_instead_of_throwing(self):
        out = self.run_probe(LISTED)
        if out["php"] < 80000:
            self.skipTest("PHP < 8: a disabled function only warns; nothing is declared")
        for fn, internal in out["internal"].items():
            with self.subTest(stand_in=fn):
                if internal is not None:
                    self.assertFalse(internal, f"{fn} is disabled: its stand-in answers")
        self.assertEqual(sorted(out["disabled"]), sorted(f for f in LISTED if not (f == "curl_exec" and out["calls"]["curl_exec"].get("value") == "no-curl")))
        for fn, res in out["calls"].items():
            with self.subTest(fn=fn):
                self.assertTrue(res["ok"], res)            # never "Call to undefined function"
                if fn == "ini_get":
                    self.assertEqual(res["value"], "96M", "ini_get still answers the real value")
                elif fn == "ignore_user_abort":
                    self.assertEqual(res["value"], 0)
                elif res.get("value") != "no-curl":
                    self.assertIs(res["value"], False, res)
        self.assertEqual(out["urlCheck"], "unresolvable", "a disabled resolver: refused, not half checked")
        inst = out["install"]
        self.assertFalse(inst["curl"], "no curl_exec: the installer takes the stream path")
        self.assertEqual(inst["ini"], "96M")
        self.assertFalse(inst["chmod"])
        self.assertIsNone(inst["mode"])

    def test_nothing_is_shadowed_when_nothing_is_disabled(self):
        """Every function of the list that the host did not disable is PHP's own (internal), never
        a stand-in — checked by reflection, not by what it returns (set_time_limit() may answer
        false on a host that refuses it without disabling it)."""
        out = self.run_probe([])
        self.assertEqual(out["disabled"], [])
        for fn, internal in out["internal"].items():
            with self.subTest(fn=fn):
                if internal is not None:          # curl_exec without the curl extension: absent
                    self.assertTrue(internal, f"{fn} is shadowed by a stand-in")
                self.assertTrue(out["calls"][fn]["ok"], out["calls"][fn])
        self.assertEqual(out["calls"]["ini_get"]["value"], "96M")


if __name__ == "__main__":
    unittest.main(verbosity=2)
