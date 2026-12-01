<?php
/* Migrations job lock and capability cache (PHP twin).
     php tests/test_audit_f02_migrations_lock.php                                  */
declare(strict_types=1);

require __DIR__ . '/mig_php_fixture.inc.php';

$root = mig_tmpdir('f02lock');
define('LUMEN_DATA_WEB', "$root/DATA_WEB");
define('LUMEN_UPLOADS_DIR', "$root/uploads");
define('LUMEN_PRIVATE_DIR', "$root/private");
@mkdir("$root/private", 0777, true);
require __DIR__ . '/../api/_migrations_lib.php';

$fails = 0;
function check(string $name, $cond, string $detail = ''): void {
    global $fails;
    echo ($cond ? "  ok   " : "  FAIL ") . $name . ($cond || $detail === '' ? '' : "  -- $detail") . "\n";
    if (!$cond) $fails++;
}

lumen_mig_ensure_dirs();
check('lock: runs the callback', lumen_mig_with_job_lock('a__b__m', fn() => 7) === 7);

// a lock path that cannot be opened at all must refuse, not run unlocked
@mkdir(lumen_mig_root() . '/x__y__m.lock', 0777, true);
$ran = false; $code = null;
try { lumen_mig_with_job_lock('x__y__m', function () use (&$ran) { $ran = true; }); }
catch (LumenMigError $e) { $code = [$e->codeName, $e->status]; }
check('lock: unopenable lock refuses with lock_unavailable 503', !$ran && $code === ['lock_unavailable', 503], json_encode($code));

// capability probes are cached on disk
@unlink(lumen_mig_root() . '/.caps.json');
[$w, $p, $l] = lumen_mig_probe_results();
$f = lumen_mig_root() . '/.caps.json';
check('caps: first call writes the cache', is_file($f));
$doc = json_decode((string)file_get_contents($f), true);
$doc['lossless'] = !$l;
file_put_contents($f, json_encode($doc));
[, , $l2] = lumen_mig_probe_results();
check('caps: second call reads the cache', $l2 === !$l);
$doc['key'] = 'other';
file_put_contents($f, json_encode($doc));
[, , $l3] = lumen_mig_probe_results();
check('caps: a changed key re-probes', $l3 === $l);

echo $fails ? "FAILED: $fails\n" : "OK\n";
exit($fails ? 1 : 0);
