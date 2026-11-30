<?php
/* Trash move safety, long folder names and request-path resolution (PHP twins).
     php tests/test_audit_f30_trash_serve.php                                    */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-f30-' . bin2hex(random_bytes(4));
mkdir($root, 0777, true);
define('LUMEN_PRIVATE_DIR', $root);
define('LUMEN_DATA_WEB', $root . '/DATA_WEB');
define('LUMEN_UPLOADS_DIR', $root . '/uploads');
require_once __DIR__ . '/../api/_trash_lib.php';
require_once __DIR__ . '/../api/_html_server.php';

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

echo "\nMove failing on one volume leaves the source whole\n";
$src = $root . '/srcdir';
mkdir($src . '/sub', 0777, true);
file_put_contents($src . '/sub/a.bin', 'abc');
file_put_contents($root . '/afile', 'x');
$ok = lumen_trash_move_dir($src, $root . '/afile/data');
check('returns false', $ok === false);
check('source intact', is_file($src . '/sub/a.bin'));
check('no hidden sibling left', glob($root . '/.trashing-*') === []);

echo "\nLong folder name\n";
$folder = 'e' . str_repeat('a', 179);
$d = LUMEN_DATA_WEB . '/3d/' . $folder;
mkdir($d . '/bricks', 0777, true);
file_put_contents($d . '/bricks/p.bin', 'xx');
file_put_contents($d . '/metadata.json', json_encode(['name' => 'L', 'type' => '3d', 'id' => '3d/' . $folder]));
[$st, $pl] = lumen_trash_move('3d/' . $folder);
check('moved', $st === 200 && !is_dir($d));
[, $list] = lumen_trash_list();
check('listed', count($list['entries']) === 1 && $list['entries'][0]['folder'] === $folder);
[$st] = lumen_trash_restore($pl['trashId']);
check('restored under the original name', $st === 200 && is_dir($d));
[, $pl] = lumen_trash_move('3d/' . $folder);
[$st] = lumen_trash_purge($pl['trashId']);
check('purged', $st === 200 && lumen_trash_list()[1]['entries'] === []);

echo "\nlumen_request_rel\n";
$rel = fn($uri, $script) => lumen_request_rel(['REQUEST_URI' => $uri, 'SCRIPT_NAME' => $script], '/var/www');
check('double slash', $rel('//admpan.html', '/_serve.php') === 'admpan.html');
check('triple slash', $rel('///viewer.html', '/_serve.php') === 'viewer.html');
check('encoded base', $rel('/my%20app/viewer.html', '/my app/_serve.php') === 'viewer.html');
check('encoded base dir index', $rel('/my%20app/', '/my app/_serve.php') === 'index.html');
check('no double decode', $rel('/%2541.html', '/_serve.php') === '%41.html');
check('traversal refused', lumen_serve_html($root, $rel('/x/%2e%2e/secret.html', '/_serve.php')) === false);

exit($fails ? 1 : 0);
