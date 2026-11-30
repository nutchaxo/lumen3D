<?php
/* admin_lib: forced Secure cookie flag, staged-release version check.
     php tests/test_audit_f01_admin_lib.php                                       */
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
$cfgDir = sys_get_temp_dir() . '/lumen-f01cfg-' . bin2hex(random_bytes(4));
mkdir($cfgDir, 0777, true);
define('LUMEN_CONFIG_DIR', $cfgDir);
require __DIR__ . '/../api/_admin_lib.php';

putenv('LUMEN_COOKIE_SECURE');
unset($_SERVER['HTTPS'], $_SERVER['LUMEN_COOKIE_SECURE'], $_SERVER['REDIRECT_LUMEN_COOKIE_SECURE']);
check('unset: not https', admin_request_is_https() === false);
putenv('LUMEN_COOKIE_SECURE=0');
check('0: not https', admin_request_is_https() === false);
putenv('LUMEN_COOKIE_SECURE=1');
check('1: https forced', admin_request_is_https() === true);
putenv('LUMEN_COOKIE_SECURE');
$_SERVER['REDIRECT_LUMEN_COOKIE_SECURE'] = 'true';
check('REDIRECT_ variant forced', admin_request_is_https() === true);
unset($_SERVER['REDIRECT_LUMEN_COOKIE_SECURE']);

$d = sys_get_temp_dir() . '/lumen-f01-' . bin2hex(random_bytes(4));
mkdir("$d/changelog", 0777, true);
file_put_contents("$d/changelog/changelog_1.0.0.md", 'x');
$r = admin_update_check_staged($d, '1.0.1');
check('older changelog refused', is_array($r) && $r['reason'] === 'version_mismatch');
check('matching changelog accepted (no version.json)', admin_update_check_staged($d, '1.0.0') === null);
file_put_contents("$d/version.json", json_encode(['web' => '0.9.0']));
check('version.json mismatch refused', (admin_update_check_staged($d, '1.0.0')['reason'] ?? '') === 'version_mismatch');
file_put_contents("$d/version.json", '{broken');
check('unreadable version.json refused', (admin_update_check_staged($d, '1.0.0')['reason'] ?? '') === 'version_mismatch');
file_put_contents("$d/version.json", json_encode(['web' => '1.0.0']));
check('version.json match accepted', admin_update_check_staged($d, '1.0.0') === null);
rrm($d);

// place_file: a missing source keeps the live file and leaves no parked copy
$p = sys_get_temp_dir() . '/lumen-f01pf-' . bin2hex(random_bytes(4));
mkdir($p, 0777, true);
file_put_contents("$p/dst.txt", 'old');
check('place_file false on missing src', admin_update_place_file("$p/nosuch.txt", "$p/dst.txt") === false);
check('dst keeps old bytes', file_get_contents("$p/dst.txt") === 'old');
check('no .lumen-old left', !file_exists("$p/dst.txt.lumen-old"));
file_put_contents("$p/new.txt", 'new');
check('place_file ok', admin_update_place_file("$p/new.txt", "$p/dst.txt") === true && file_get_contents("$p/dst.txt") === 'new');
rrm($p);

// instance migration: emptied maps stay JSON objects
file_put_contents("$cfgDir/instance.json", '{"pageTitles":{"wholemount":"X"},"nav":{"showTracking":true},"variables":{},"datasetTypes":{"tracking":{"label":"t"}}}');
lumen_migration_instance();
$out = (string)file_get_contents("$cfgDir/instance.json");
$o = json_decode($out);
check('pageTitles migrated to 2d', isset($o->pageTitles->{'2d'}) && $o->pageTitles->{'2d'} === 'X');
check('nav emptied stays object', $o->nav instanceof stdClass);
check('datasetTypes emptied stays object', $o->datasetTypes instanceof stdClass);
check('variables {} stays object', $o->variables instanceof stdClass);
file_put_contents("$cfgDir/instance.json", '{"pageTitles":{"tracking":"x"},"nav":{"showTracking":1}}');
lumen_migration_instance();
$o = json_decode((string)file_get_contents("$cfgDir/instance.json"));
check('pageTitles emptied stays object', $o->pageTitles instanceof stdClass && $o->nav instanceof stdClass);
rrm($cfgDir);

// stale staging sweep: old dirs go, a fresh one stays
$sw = sys_get_temp_dir() . '/lumen-f01sw-' . bin2hex(random_bytes(4));
mkdir("$sw/.mkt-old", 0777, true); file_put_contents("$sw/.mkt-old/f", 'x');
mkdir("$sw/.mkt-new", 0777, true);
mkdir("$sw/other-old", 0777, true);
touch("$sw/.mkt-old", time() - 7200);
touch("$sw/other-old", time() - 7200);
admin_sweep_stale_staging($sw, '.mkt-');
check('old staging dir swept', !file_exists("$sw/.mkt-old"));
check('fresh staging dir kept', is_dir("$sw/.mkt-new"));
check('other prefix untouched', is_dir("$sw/other-old"));
rrm($sw);
exit($fails ? 1 : 0);
