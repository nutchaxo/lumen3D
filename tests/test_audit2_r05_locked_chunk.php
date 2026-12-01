<?php
/* A chunk of a locked, finished thumbnail answers 200 skipped:locked even when
   it carries the file id from before the lock (the lock re-issues the id).
     php tests/test_audit2_r05_locked_chunk.php                                  */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-r05-' . bin2hex(random_bytes(4));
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

$webp = 'RIFF' . pack('V', 4) . 'WEBP';
$size = 2000;
$plan = lumen_up_plan([['type' => '3d', 'folder' => 'TH', 'files' => [['path' => 'thumbnail.webp', 'size' => $size]]]], LUMEN_UP_DEFAULT_CHUNK);
$fid = $plan['datasets'][0]['files'][0]['fileId'];
[$st, ] = lumen_up_write_thumbnail('3d', 'TH', $webp);
check('thumbnail saved from the editor', $st === 200);
$data = str_repeat('a', $size);
[$st, $pl] = lumen_up_write_chunk_journal('3d', 'TH', 'thumbnail.webp', 0, $data, '', $fid);
check('late chunk with the pre-lock id is skipped as locked, not refused', $st === 200 && ($pl['skipped'] ?? '') === 'locked');

$plan2 = lumen_up_plan([['type' => '3d', 'folder' => 'RT', 'files' => [['path' => 'bricks/lod0/c0/pack_00.bin', 'size' => 10]]]], LUMEN_UP_DEFAULT_CHUNK);
$f2 = $plan2['datasets'][0]['files'][0]['fileId'];
[$st, $pl] = lumen_up_write_chunk_journal('3d', 'RT', 'bricks/lod0/c0/pack_00.bin', 0, str_repeat('b', 10), '', $f2 + 1000);
check('a foreign id on an unlocked file is still refused', $st === 409 && ($pl['error'] ?? '') === 'file_not_planned');

echo $fails ? "FAILED: $fails\n" : "all ok\n";
exit($fails ? 1 : 0);
