<?php
/* api/_trash_lib.php: copies in flight survive, '.purge-' grace, safe rebuilt folder,
   vanishing tree.   php tests/test_audit2_r08_trash_php.php                       */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-trash-r08-' . bin2hex(random_bytes(4));
mkdir($root, 0777, true);
define('LUMEN_PRIVATE_DIR', $root);
define('LUMEN_DATA_WEB', $root . '/DATA_WEB');
define('LUMEN_UPLOADS_DIR', $root . '/uploads');
require_once __DIR__ . '/../api/_trash_lib.php';

function rrm(string $d): void {
    if (!is_dir($d)) return;
    foreach (scandir($d) ?: [] as $f) {
        if ($f === '.' || $f === '..') continue;
        $p = "$d/$f";
        is_dir($p) ? rrm($p) : @unlink($p);
    }
    @rmdir($d);
}
register_shutdown_function(function () use ($root) { rrm($root); });
$fails = 0;
function check(string $name, $cond): void {
    global $fails;
    echo ($cond ? "  ok   " : "  FAIL ") . "$name\n";
    if (!$cond) $fails++;
}

$old = time() - 5 * 86400;
$edir = lumen_trash_root() . '/3d__x__20200101T000000Z-abcdef';
mkdir($edir . '/.part-data-x', 0777, true);
file_put_contents($edir . '/entry.json', '{}');
file_put_contents($edir . '/.part-data-x/pack.bin', '1');
touch($edir . '/entry.json', $old);
touch($edir . '/.part-data-x', $old);
touch($edir, $old);

echo "In flight\n";
lumen_trash_purge_expired(time() + 3 * 3600, 5.0);
check('fresh inner file keeps the entry', is_dir($edir));
touch($edir . '/.part-data-x/pack.bin', $old);
touch($edir . '/.part-data-x', $old);
touch($edir, $old);
lumen_trash_purge_expired(time() + 3 * 3600, 5.0);
check('everything older than 24 h is reclaimed', !is_dir($edir));

echo "\nSweep\n";
$base = LUMEN_DATA_WEB . '/3d';
mkdir($base . '/.part-a-1/d', 0777, true);
file_put_contents($base . '/.part-a-1/d/f', '1');
touch($base . '/.part-a-1', $old);
mkdir($base . '/.purge-b-1', 0777, true);
touch($base . '/.purge-b-1', time() - 7200);
mkdir($base . '/.purge-c-1', 0777, true);
lumen_trash_sweep_leftovers($base);
check('.part with fresh grandchild kept', is_dir($base . '/.part-a-1'));
mkdir($base . '/.x.restoring-1/d', 0777, true);
file_put_contents($base . '/.x.restoring-1/d/f', '1');
touch($base . '/.x.restoring-1', $old);
lumen_trash_purge_expired(time(), 5.0);
check('.restoring with fresh grandchild survives purge', is_dir($base . '/.x.restoring-1'));
check('.purge past grace erased', !is_dir($base . '/.purge-b-1'));
check('young .purge kept', is_dir($base . '/.purge-c-1'));
lumen_trash_sweep_leftovers($base, time() + 3 * 86400);
check('.restoring with no recent write erased', !is_dir($base . '/.x.restoring-1'));

echo "\nRebuild / budget\n";
$bad = lumen_trash_root() . '/3d__..__20200101T000000Z-abcdef';
mkdir($bad . '/data', 0777, true);
check('folder ".." refused', lumen_trash_rebuild_entry($bad) === null);
check('erase of a missing tree is ok', lumen_up_rrmdir_budget($root . '/nope', microtime(true) + 1) === true);

exit($fails ? 1 : 0);
