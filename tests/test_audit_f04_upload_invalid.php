<?php
/* api/_upload_lib.php: a rejected file stays rejected after a late log record, a
   journal write failure fails the plan, and atomic-write temp files never block a publish.
     php tests/test_audit_f04_upload_invalid.php                                  */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-auditf04b-' . bin2hex(random_bytes(4));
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

echo "invalid file is not revived by a late log record\n";
$rel = 'thumbnail.webp';
$data = 'not an image at all';
$p = lumen_up_plan([['type' => '3d', 'folder' => 'IV', 'files' => [['path' => $rel, 'size' => strlen($data)]]]], LUMEN_UP_DEFAULT_CHUNK);
$fid = $p['datasets'][0]['files'][0]['fileId'];
[$st, ] = lumen_up_write_chunk('3d', 'IV', $rel, 0, $data, hash('sha256', $data), $fid);
check('chunk stored', $st === 200);
[$st, $body] = lumen_up_finalize('3d', 'IV', $rel, null);
check('finalize answers 422', $st === 422 && ($body['error'] ?? '') === 'invalid_content');
lumen_up_append_log('3d', 'IV', $fid, 0);
$j = lumen_up_load_journal('3d', 'IV');
check('not done after the late record', empty($j['files'][$rel]['done']));
[$st, ] = lumen_up_write_chunk('3d', 'IV', $rel, 0, $data, hash('sha256', $data), $fid);
check('late chunk of the old id refused', $st === 409);
$v = lumen_up_validate_dataset('3d', 'IV');
check('validate reports it incomplete', in_array('incomplete_files', $v['errors'], true) && in_array($rel, $v['warnings'], true));
$p = lumen_up_plan([['type' => '3d', 'folder' => 'IV', 'files' => [['path' => $rel, 'size' => strlen($data)]]]], LUMEN_UP_DEFAULT_CHUNK);
check('re-drop re-sends the file', $p['datasets'][0]['files'][0]['missing'] === [0]);

echo "plan fails when the journal cannot be written\n";
$table = (string)lumen_up_table_path('3d', 'WF');
@mkdir($table, 0777, true);
file_put_contents("$table/keep", 'x');
$p = lumen_up_plan([['type' => '3d', 'folder' => 'WF', 'files' => [['path' => $rel, 'size' => 5]]]], LUMEN_UP_DEFAULT_CHUNK);
$row = $p['datasets'][0];
check('row carries a write error and no files', in_array($row['error'] ?? '', ['write_failed', 'insufficient_disk'], true) && $row['files'] === []);
rrm($table);

echo "atomic-write temp files do not count as stray\n";
$ok = '{"type":"3d","id":"3d/TM","name":"x"}';
$dir = lumen_up_dataset_dir('3d', 'TM');
@mkdir($dir, 0777, true);
file_put_contents("$dir/.tmp-abc123def456", 'x');
file_put_contents("$dir/.lumen-tmp-x", 'x');
file_put_contents("$dir/.other", 'x');
$stray = lumen_up_find_stray($dir, '3d');
check('tmp names skipped, other dotfile still stray', $stray === ['.other']);
lumen_up_sweep_tmp_files($dir);
check('sweep removes temps only', !is_file("$dir/.tmp-abc123def456") && !is_file("$dir/.lumen-tmp-x") && is_file("$dir/.other"));

echo "a staged dataset with temp leftovers validates and publishes without them\n";
$mb = json_encode(['id' => '3d/PB', 'name' => 'PB', 'type' => '3d',
    'dimensions' => ['x' => 64, 'y' => 64, 'z' => 64, 'c' => 1], 'channels' => [['name' => 'c0']]]);
$nb = json_encode(['version' => 2, 'brickSize' => 64,
    'levels' => [['level' => 0, 'dimensions' => ['x' => 64, 'y' => 64, 'z' => 64]]],
    'brickTransport' => ['brickToPack' => ['b' => ['url' => 'lod0/c0/pack_00.bin', 'offset' => 0, 'length' => 10]]]]);
$blobs = ['metadata.json' => $mb, 'bricks/manifest.json' => $nb,
          'bricks/lod0/c0/pack_00.bin' => str_repeat('X', 10), 'thumbnail.webp' => 'RIFF' . str_repeat('0', 20)];
$files = [];
foreach ($blobs as $r => $d) $files[] = ['path' => $r, 'size' => strlen($d)];
lumen_up_plan([['type' => '3d', 'folder' => 'PB', 'files' => $files]], LUMEN_UP_DEFAULT_CHUNK);
foreach ($blobs as $r => $d) {
    lumen_up_write_chunk('3d', 'PB', $r, 0, $d, hash('sha256', $d));
    lumen_up_finalize('3d', 'PB', $r, null);
}
$pdir = lumen_up_dataset_dir('3d', 'PB');
file_put_contents("$pdir/.tmp-abc123def456", 'x');
file_put_contents("$pdir/bricks/.lumen-tmp-x", 'x');
$v = lumen_up_validate_dataset('3d', 'PB');
check('validate ok with temp leftovers', !empty($v['ok']));
file_put_contents("$pdir/.other", 'x');
$v = lumen_up_validate_dataset('3d', 'PB');
check('a non-temp dotfile is still stray', empty($v['ok']));
@unlink("$pdir/.other");
[$st, ] = lumen_up_publish('3d', 'PB', false, false);
$pub = data_web() . '/3d/PB';
check('publish succeeds', $st === 200 && is_file("$pub/metadata.json"));
check('no temp file was carried', !is_file("$pub/.tmp-abc123def456") && !is_file("$pub/bricks/.lumen-tmp-x"));

echo $fails === 0 ? "\nALL PASS\n" : "\n$fails FAILURE(S)\n";
exit($fails === 0 ? 0 : 1);
