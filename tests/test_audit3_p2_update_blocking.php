<?php
/* admin_update_blocking: refuses an update only when it would LOSE a working render mode.
     php tests/test_audit3_p2_update_blocking.php                                  */
declare(strict_types=1);
$fails = 0;
function check(string $name, $cond): void {
    global $fails;
    echo ($cond ? "  ok   " : "  FAIL ") . "$name\n";
    if (!$cond) $fails++;
}
function rrm(string $d): void {
    if (!is_dir($d)) return;
    foreach (scandir($d) ?: [] as $f) {
        if ($f === '.' || $f === '..') continue;
        $p = "$d/$f";
        is_dir($p) ? rrm($p) : @unlink($p);
    }
    @rmdir($d);
}
// A private copy of the library: admin_root() is dirname(__DIR__), so the plugin
// folders and the changelog it reads are the ones of this throwaway tree.
$root = sys_get_temp_dir() . '/lumen-p2blk-' . bin2hex(random_bytes(4));
mkdir("$root/api", 0777, true);
mkdir("$root/changelog", 0777, true);
foreach (glob(__DIR__ . '/../api/*.php') ?: [] as $f) copy($f, "$root/api/" . basename($f));
file_put_contents("$root/changelog/changelog_1.5.0.md", 'x');
function mk(string $root, string $placement, string $id, $compat): void {
    $dir = "$root/js/modules/$placement/$id";
    mkdir($dir, 0777, true);
    $meta = ['id' => $id, 'name' => $id, 'placement' => $placement];
    if ($compat !== null) $meta['platformCompat'] = $compat;
    file_put_contents("$dir/plugin.json", json_encode($meta));
}
define('LUMEN_CONFIG_DIR', "$root/config");
mkdir("$root/config", 0777, true);
require "$root/api/_admin_lib.php";

// 1. no shader at all: nothing to lose, no blocking entry
mk($root, 'tools', 'grid', '1.x');
check('no shader: no blocking entry', admin_update_blocking('2.0.0') === []);

// 2. an enabled shader compatible now but not with the target: exactly one entry
mk($root, 'shaders', 'fluo', '1.x');
$b = admin_update_blocking('2.0.0');
check('lost render mode: one entry', count($b) === 1);
check('lost render mode: reason', ($b[0]['reason'] ?? '') === 'no_render_mode');
check('shader compatible with target: no entry', admin_update_blocking('1.9.0') === []);
check('empty target: no entry', admin_update_blocking('') === []);

// 3. a disabled shader is not 'now'
file_put_contents(disabled_file(), json_encode(['disabled' => ['shaders/fluo']]));
check('disabled shader does not count', admin_update_blocking('2.0.0') === []);
@unlink(disabled_file());

// 4. a shader already incompatible with the installed version is not 'now' either
rrm("$root/js/modules/shaders/fluo");
mk($root, 'shaders', 'future', '3.x');
check('already unusable shader does not count', admin_update_blocking('2.0.0') === []);

rrm($root);
echo $fails ? "FAILED ($fails)\n" : "ALL OK\n";
exit($fails ? 1 : 0);
