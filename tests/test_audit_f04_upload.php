<?php
/* Regressions of api/_upload_lib.php: re-plan with a smaller size, control
   characters in a path, empty-object metadata, late chunk after a discard, and the
   publish lock that guards the recovery of publish leftovers.
     php tests/test_audit_f04_upload.php                                        */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-auditf04-' . bin2hex(random_bytes(4));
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
function put(string $folder, string $rel, string $data, int $fileId): array {
    return lumen_up_write_chunk('3d', $folder, $rel, 0, $data, hash('sha256', $data), $fileId);
}

echo "re-plan with a smaller size\n";
$rel = 'bricks/lod0/c0/pack_00.bin';
$f = plan1('RP', $rel, 40);
[$st, ] = put('RP', $rel, str_repeat('A', 40), $f['fileId']);
check('first chunk', $st === 200);
$f = plan1('RP', $rel, 30);
[$st, ] = put('RP', $rel, str_repeat('B', 30), $f['fileId']);
[$st2, ] = lumen_up_finalize('3d', 'RP', $rel, null);
check('chunk after re-plan', $st === 200);
check('file_done after a smaller re-plan', $st2 === 200 && filesize(lumen_up_file_path('3d', 'RP', $rel)) === 30);
plan1('RP', 'thumbnail.webp', 5);
file_put_contents(lumen_up_file_path('3d', 'RP', 'thumbnail.webp'), 'zzzzzzzzzz');
plan1('RP', 'thumbnail.webp', 0);
check('size-0 re-plan empties stale bytes', filesize(lumen_up_file_path('3d', 'RP', 'thumbnail.webp')) === 0);

echo "control characters\n";
check('LF after a live pack refused', lumen_up_classify('live', "bricks/t0/lod0/c0/pack_0.bin\n") === null);
check('CR in a download refused', lumen_up_classify('3d', "download/a.txt\r") === null);
check('safe_rel refuses DEL', lumen_up_safe_rel("download/a\x7f.txt") === null);
check('plain live pack accepted', lumen_up_classify('live', 'bricks/t0/lod0/c0/pack_0.bin') !== null);

echo "staged metadata keeps {}\n";
$mb = '{"name":"x","exposure":{}}';
plan1('MD', 'metadata.json', strlen($mb));
lumen_up_write_chunk('3d', 'MD', 'metadata.json', 0, $mb, hash('sha256', $mb), null);
lumen_up_finalize('3d', 'MD', 'metadata.json', null);
$meta = lumen_up_read_metadata('3d', 'MD');
check('read keeps the empty object', is_array($meta) && json_encode($meta['exposure']) === '{}');

echo "late chunk after discard\n";
$f = plan1('DC', $rel, 10);
lumen_up_discard('3d', 'DC');
[$st, ] = put('DC', $rel, str_repeat('C', 10), $f['fileId']);
check('late chunk refused', $st === 409);
check('no staging folder left', !is_dir(lumen_up_dataset_dir('3d', 'DC')));

echo "publish lock\n";
$base = data_web() . '/3d';
@mkdir("$base/PL", 0777, true);
@mkdir("$base/.incoming-PL-1", 0777, true);
@mkdir("$base/.replaced-PL-1", 0777, true);
$h = lumen_up_publish_lock(true);
check('lock taken', $h !== null);
check('recovery yields while a publish holds the lock',
    lumen_up_recover_publish_leftovers() === [] && is_dir("$base/.incoming-PL-1") && is_dir("$base/.replaced-PL-1"));
flock($h, LOCK_UN); fclose($h);
lumen_up_recover_publish_leftovers();
check('recovery settles once free', !is_dir("$base/.incoming-PL-1") && !is_dir("$base/.replaced-PL-1"));

echo $fails === 0 ? "\nALL PASS\n" : "\n$fails FAILURE(S)\n";
exit($fails === 0 ? 0 : 1);
