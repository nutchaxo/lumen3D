<?php
/* Long folder names in the trash and request-path normalisation of the HTML server.
     php tests/test_audit_f30_trash_rel.php                                         */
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
        is_dir("$d/$f") ? rrm("$d/$f") : @unlink("$d/$f");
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

$folder = str_repeat('a', 180);
$d = LUMEN_DATA_WEB . "/3d/$folder";
mkdir($d . '/bricks', 0777, true);
file_put_contents($d . '/bricks/p.bin', 'xyz');
file_put_contents($d . '/metadata.json', json_encode(['name' => 'L', 'type' => '3d', 'id' => "3d/$folder"]));
[$st, $pl] = lumen_trash_move("3d/$folder");
check('long folder moves', $st === 200 && !is_dir($d));
[, $list] = lumen_trash_list();
check('long folder listed', count($list['entries']) === 1 && $list['entries'][0]['folder'] === $folder);
[$st] = lumen_trash_restore($pl['trashId']);
check('long folder restored', $st === 200 && is_file($d . '/bricks/p.bin'));
[, $pl] = lumen_trash_move("3d/$folder");
[$st] = lumen_trash_purge($pl['trashId']);
check('long folder purged', $st === 200);

$s = ['SCRIPT_NAME' => '/_serve.php'];
check('//admpan.html', lumen_request_rel($s + ['REQUEST_URI' => '//admpan.html'], '/var/www') === 'admpan.html');
check('///viewer.html', lumen_request_rel($s + ['REQUEST_URI' => '///viewer.html?x=1'], '/var/www') === 'viewer.html');
check('encoded mount', lumen_request_rel(['REQUEST_URI' => '/my%20app/viewer.html', 'SCRIPT_NAME' => '/my app/_serve.php'], '/var/www/my app') === 'viewer.html');
check('encoded mount root', lumen_request_rel(['REQUEST_URI' => '/my%20app/', 'SCRIPT_NAME' => '/my app/_serve.php'], '/var/www/my app') === 'index.html');

exit($fails ? 1 : 0);
