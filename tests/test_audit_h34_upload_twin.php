<?php
/* Twin parity of api/_upload_lib.php with upload_staging.py: thumbnail lock,
   not_staged publish, discard marker recovery, stale-tail truncation, missing
   store walk, locked staged-metadata merge.
     php tests/test_audit_h34_upload_twin.php                                   */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-audith34-' . bin2hex(random_bytes(4));
@mkdir($root . '/api', 0777, true);
@mkdir($root . '/DATA_WEB/3d', 0777, true);
@mkdir($root . '/changelog', 0777, true);
copy(__DIR__ . '/../api/_admin_lib.php',  $root . '/api/_admin_lib.php');
copy(__DIR__ . '/../api/_upload_lib.php', $root . '/api/_upload_lib.php');
file_put_contents($root . '/changelog/changelog_1.42.0.md', 'x');
require_once $root . '/api/_upload_lib.php';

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
function plan1(string $folder, string $rel, int $size): array {
    $p = lumen_up_plan([['type' => '3d', 'folder' => $folder, 'files' => [['path' => $rel, 'size' => $size]]]], LUMEN_UP_DEFAULT_CHUNK);
    return $p['datasets'][0]['files'][0];
}

echo "timepoint regex and control characters\n";
check('trailing newline refused', lumen_up_classify('live', "bricks/t001/manifest.json\n") === null);
check('tab in a segment refused', lumen_up_safe_rel("a\tb") === null);

echo "thumbnail lock\n";
$webp = 'RIFF' . pack('V', 4) . 'WEBP';
plan1('TH', 'thumbnail.webp', 7);
[$st, ] = lumen_up_write_thumbnail('3d', 'TH', $webp);
check('thumbnail saved', $st === 200);
$j = lumen_up_load_journal('3d', 'TH');
check('journal thumbLocked', !empty($j['thumbLocked']));
$p = lumen_up_plan([['type' => '3d', 'folder' => 'TH', 'files' => [['path' => 'thumbnail.webp', 'size' => 7]]]], LUMEN_UP_DEFAULT_CHUNK);
$f = $p['datasets'][0]['files'][0];
check('re-plan skips locked', ($f['skip'] ?? null) === 'locked' && $f['done'] === true);
check('plan reports thumbLocked', !empty($p['datasets'][0]['thumbLocked']));
check('bytes untouched', file_get_contents(lumen_up_file_path('3d', 'TH', 'thumbnail.webp')) === $webp);
$data = 'abcdefg';
[$st, $pl] = lumen_up_write_chunk('3d', 'TH', 'thumbnail.webp', 0, $data, hash('sha256', $data), $f['fileId'] ?? null);
check('chunk answers skipped locked', $st === 200 && ($pl['skipped'] ?? null) === 'locked');
check('bytes still untouched', file_get_contents(lumen_up_file_path('3d', 'TH', 'thumbnail.webp')) === $webp);
$d = lumen_up_describe('3d', 'TH');
check('describe reports thumbLocked', !empty($d['thumbLocked']));

echo "publish of a dataset that is not staged\n";
[$st, $pl] = lumen_up_publish('3d', 'NOPE', true, true);
check('409 not_staged', $st === 409 && ($pl['error'] ?? null) === 'not_staged');

echo "discard marker and leftovers\n";
$base = data_web() . '/3d';
@mkdir("$base/.replaced-DM-1", 0777, true);
touch("$base/.replaced-DM-1/" . LUMEN_UP_DISCARD_MARKER);
@mkdir("$base/.discard-DM-2", 0777, true);
@mkdir("$base/.replaced-RS-1", 0777, true);
lumen_up_recover_publish_leftovers();
check('marked .replaced not restored', !is_dir("$base/DM") && !is_dir("$base/.replaced-DM-1"));
check('.discard removed', !is_dir("$base/.discard-DM-2"));
check('unmarked .replaced still restored', is_dir("$base/RS"));

echo "stale tail truncated at finalize\n";
$rel = 'bricks/lod0/c0/pack_00.bin';
$f = plan1('TR', $rel, 10);
$dest = lumen_up_file_path('3d', 'TR', $rel);
@mkdir(dirname($dest), 0777, true);
file_put_contents($dest, str_repeat('Z', 30));
$data = str_repeat('A', 10);
lumen_up_write_chunk('3d', 'TR', $rel, 0, $data, hash('sha256', $data), $f['fileId']);
[$st, $pl] = lumen_up_finalize('3d', 'TR', $rel, null);
check('longer file finalizes', ($st === 200 || ($pl['error'] ?? '') !== 'size_mismatch') && filesize($dest) === 10);

echo "staged metadata merged under the lock\n";
$mb = '{"name":"x","dimensions":{"x":1,"y":1,"z":1,"c":1},"channels":[{"name":"a"}]}';
plan1('SM', 'metadata.json', strlen($mb));
lumen_up_write_chunk('3d', 'SM', 'metadata.json', 0, $mb, hash('sha256', $mb), null);
lumen_up_finalize('3d', 'SM', 'metadata.json', null);
lumen_up_write_metadata('3d', 'SM', ['line' => 'A']);
lumen_up_write_metadata('3d', 'SM', ['stage' => 'E9.5']);
$m = lumen_up_read_metadata('3d', 'SM');
check('both saves present', ($m['line'] ?? null) === 'A' && ($m['stage'] ?? null) === 'E9.5' && ($m['name'] ?? null) === 'x');

echo $fails === 0 ? "ALL OK\n" : "$fails FAILED\n";
exit($fails === 0 ? 0 : 1);
