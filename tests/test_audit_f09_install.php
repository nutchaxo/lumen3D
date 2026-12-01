<?php
/* install.php: finalize ordering, permission-walk scope, download stall counter,
   no seeded static catalog.
     php tests/test_audit_f09_install.php                                          */
declare(strict_types=1);

define('LUMEN_INSTALL_LIB', true);
require __DIR__ . '/../install.php';

$fails = 0;
function check(string $name, $cond): void {
    global $fails;
    echo ($cond ? "  ok   " : "  FAIL ") . "$name\n";
    if (!$cond) $fails++;
}
$src = (string)file_get_contents(__DIR__ . '/../install.php');

echo "stall counter\n";
check('growth resets', progress_stalled(100, ['complete' => false, 'received' => 200, 'status' => 206], 2) === 0);
check('no growth counts', progress_stalled(200, ['complete' => false, 'received' => 200, 'status' => 206], 1) === 2);
check('a restart to zero counts', progress_stalled(200, ['complete' => false, 'received' => 0, 'status' => 416], 0) === 1);
check('416 counts even with growth', progress_stalled(0, ['complete' => false, 'received' => 5, 'status' => 416], 0) === 1);
check('complete resets', progress_stalled(200, ['complete' => true, 'received' => 200, 'status' => 206], 2) === 0);

echo "\npermission walk\n";
check('DATA_WEB and uploads are not walked', is_perm_walk_pruned('DATA_WEB') && is_perm_walk_pruned('uploads') && is_perm_walk_pruned('api/page-versions'));
check('code directories are walked', !is_perm_walk_pruned('api') && !is_perm_walk_pruned('js') && !is_perm_walk_pruned('DATA_WEB/3d'));
check('per-path modes, not one widened mode', strpos($src, '$want = $info->isDir() ? dir_mode_for((string)$path) : file_mode_for((string)$path);') !== false);
check('the walk has its own cap and reports truncation', strpos($src, 'PERM_WALK_MAX') !== false && strpos($src, "'permsTruncated'") !== false);

echo "\nfinalize order\n";
$a = strpos($src, 'function handle_finalize');
$body = substr($src, $a, strpos($src, 'function handle_reset') - $a);
$pArt = strpos($body, 'clear_artifacts(false)');
$pWalk = strpos($body, 'apply_tree_modes()');
$pLock = strpos($body, 'file_put_contents(tpath(LOCK_FILE)');
$pState = strpos($body, 'clear_artifacts(true)');
check('zip dropped, then walk, then lock, then state', $pArt !== false && $pArt < $pWalk && $pWalk < $pLock && $pLock < $pState);

echo "\ncatalog\n";
check('no static catalog seeded', strpos($src, 'DATA_WEB/catalog.json') === false);

echo $fails ? "\n$fails FAILED\n" : "\nALL PASS\n";
exit($fails ? 1 : 0);
