<?php
/* api/_trash_lib.php: reclamation under a time budget, entries whose entry.json is
   unreadable, long folder names.   php tests/test_audit_h11_trash_php.php            */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-trash-h11-' . bin2hex(random_bytes(4));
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
function make(string $type, string $folder, string $name): string {
    $d = LUMEN_DATA_WEB . "/$type/$folder";
    @mkdir($d . '/bricks', 0777, true);
    for ($i = 0; $i < 5; $i++) file_put_contents($d . "/bricks/p$i.bin", 'xxxx');
    file_put_contents($d . '/metadata.json', json_encode(['name' => $name, 'type' => $type, 'id' => "$type/$folder"]));
    return $d;
}

echo "Budget\n";
make('3d', 'big', 'Big');
$tid = lumen_trash_move('3d/big')[1]['trashId'];
$late = time() + 61 * 86400;
$gone = lumen_trash_purge_expired($late, 0.0);
check('budget 0: row hidden at once', !in_array($tid, array_column(lumen_trash_list()[1]['entries'], 'trashId'), true)
    && lumen_trash_restore($tid)[0] === 404);
lumen_trash_purge_expired($late, 5.0);
$left = array_filter((array)scandir(lumen_trash_root()), fn($n) => $n !== '.' && $n !== '..');
check('a later call finishes it', $left === []);

echo "\nUnreadable entry.json\n";
make('3d', 'keep', 'Keep');
$tid = lumen_trash_move('3d/keep')[1]['trashId'];
$edir = lumen_trash_root() . '/' . $tid;
file_put_contents($edir . '/entry.json', '{broken');
touch($edir, time() - 7200);
$now = time();
lumen_trash_purge_expired($now, 5.0);
$e = json_decode((string)@file_get_contents($edir . '/entry.json'), true);
check('data kept and entry rebuilt', is_dir($edir . '/data') && is_array($e) && $e['folder'] === 'keep' && $e['type'] === '3d');
$exp = lumen_trash_parse_iso($e['expiresAt'] ?? null);
check('expiry = stamp + retention', $exp !== null && abs($exp - ($now + 60 * 86400)) < 5);
check('restorable', lumen_trash_restore($tid)[0] === 200);

echo "\nLong folder\n";
$long = str_repeat('a', 175);
make('3d', $long, 'Long');
[$st, $pl] = lumen_trash_move('3d/' . $long);
check('id stays short, entry keeps the folder', $st === 200 && strlen($pl['trashId']) <= 200
    && lumen_trash_list()[1]['entries'][0]['folder'] === $long);
check('restored under the full name', lumen_trash_restore($pl['trashId'])[0] === 200 && is_dir(LUMEN_DATA_WEB . '/3d/' . $long));

echo $fails ? "\n$fails FAILED\n" : "\nall ok\n";
exit($fails ? 1 : 0);
