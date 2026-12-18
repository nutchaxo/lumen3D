<?php
/* PHP twin of tests/test_upload_staging.py — asserts api/_upload_lib.php agrees
   with upload_staging.py on the path allowlist, the resume bitmap, the chunk
   integrity checks, whole-dataset validation and publish.

   The two backends share ONE journal format on purpose: a store written by the
   Python dev server must resume unchanged under a PHP host and vice versa (an
   operator who moves a deployment mid-import should not lose the transfer). The
   cross-backend fixture at the end pins that.

   admin_root() is dirname(__DIR__) of the library, so both libraries are
   exercised from a COPY inside a throwaway web root.
     php tests/test_upload_php.php                                              */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-upload-' . bin2hex(random_bytes(4));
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

// ── 1. Path allowlist ────────────────────────────────────────────────────────
echo "path allowlist\n";
$allowed = [
    ['3d', 'metadata.json'], ['3d', 'thumbnail.webp'], ['3d', 'bricks/manifest.json'],
    ['3d', 'bricks/lod0/c0/pack_00.bin'], ['3d', 'bricks/lod3/rgba/pack_12.bin'],
    ['3d', 'download/orig.ims'], ['live', 'bricks/t000/lod2/c0/pack_00.bin'],
    ['live', 'model.glb'], ['live', 'tracks.json.gz'],
    ['2d', 'metadata.json'], ['2d', 'preview.webp'], ['2d', 'image.webp'],
    ['2d', 'download/photo.tif'],
    // Format-2 planes (DOCS/dataset-migrations/SPEC.md §11).
    ['3d', 'planes/manifest.json'], ['3d', 'planes/z00000.bin'], ['3d', 'planes/z00256.bin'],
    ['live', 'planes/t000/manifest.json'], ['live', 'planes/t012/z00063.bin'], ['live', 'planes/manifest.json'],
];
foreach ($allowed as [$t, $p]) check("allow  $t/$p", lumen_up_classify($t, $p) !== null);
check('planes ride in the last tier', lumen_up_classify('3d', 'planes/z00001.bin') === [LUMEN_UP_TIER_EXTRA, 'planes_pack']
    && lumen_up_classify('live', 'planes/t003/manifest.json') === [LUMEN_UP_TIER_EXTRA, 'planes_manifest']);
$tmpPlane = tempnam(sys_get_temp_dir(), 'lpl');
file_put_contents($tmpPlane, 'LPLN' . pack('vvvvV', 1, 1, 1, 1, 0) . pack('PV', 0, 0));
check('a well-formed plane pack passes its content check', lumen_up_validate_file('3d', 'planes/z00000.bin', $tmpPlane, 'planes_pack') === [true, null]);
file_put_contents($tmpPlane, 'LPLN' . pack('vvvvV', 1, 4, 8, 8, 0));
check('a plane pack shorter than its entry table is refused', lumen_up_validate_file('3d', 'planes/z00000.bin', $tmpPlane, 'planes_pack') === [false, 'planes_pack_bad_header']);
file_put_contents($tmpPlane, str_repeat("\0", 40));
check('a plane pack without its magic is refused', lumen_up_validate_file('3d', 'planes/z00000.bin', $tmpPlane, 'planes_pack') === [false, 'planes_pack_bad_magic']);
file_put_contents($tmpPlane, '{"schema":"other"}');
check('a planes manifest of another schema is refused', lumen_up_validate_file('3d', 'planes/manifest.json', $tmpPlane, 'planes_manifest') === [false, 'planes_manifest_invalid']);
file_put_contents($tmpPlane, '{"schema":"lumen-planes-v1"}');
check('a planes manifest passes its content check', lumen_up_validate_file('3d', 'planes/manifest.json', $tmpPlane, 'planes_manifest') === [true, null]);
@unlink($tmpPlane);

$refused = [
    ['3d', 'evil.php'], ['3d', '.htaccess'], ['3d', 'index.html'],
    ['3d', '../../api/admin_credential.json'], ['3d', 'bricks/../../evil.js'],
    ['3d', 'download/evil.php'], ['3d', 'download/sub/dir.ims'],
    ['3d', 'bricks/t000/lod0/c0/pack_00.bin'],       // timepoints are live only
    ['3d', 'bricks/lod0/c0/pack_00.bin.php'], ['3d', 'bricks/lod0/../../../x.php'],
    ['3d', '/etc/passwd'], ['3d', 'bricks/lod0/c0/.hidden.bin'],
    ['3d', 'bricks/%2e%2e/x.bin'], ['3d', 'bricks/.%2E/x.bin'], ['3d', 'bricks/a%2fb.bin'],
    ['3d', 'image.webp'],                              // display copies: 2D only
    ['2d', 'bricks/manifest.json'], ['2d', 'bricks/lod0/c0/pack_00.bin'],
    ['2d', 'model.glb'],
    // The former spellings are not types any more: no alias, nothing is staged under them.
    ['fixed', 'metadata.json'], ['wholemount', 'image.webp'],
    ['2d', 'planes/manifest.json'], ['3d', 'planes/t000/z00000.bin'], ['3d', 'planes/z12.bin'],
    ['3d', 'planes/z00000.bin.php'], ['3d', 'planes/index.html'], ['3d', 'planes/.planes-incoming/z00000.bin'],
    ['live', 'planes/t1/z00000.bin'], ['live', 'planes/t000/sub/z00000.bin'], ['3d', "planes/z00000.bin\n"],
];
foreach ($refused as [$t, $p]) check("refuse $t/$p", lumen_up_classify($t, $p) === null);

// ── 2. Tiering: the coarsest LOD is what makes a dataset openable ────────────
echo "tiering\n";
$files = [
    ['path' => 'metadata.json', 'size' => 1, 'kind' => 'metadata', 'tier' => 0],
    ['path' => 'bricks/lod0/c0/pack_00.bin', 'size' => 1, 'kind' => 'pack', 'tier' => 3],
    ['path' => 'bricks/lod2/c0/pack_00.bin', 'size' => 1, 'kind' => 'pack', 'tier' => 2],
    ['path' => 'bricks/lod4/c0/pack_00.bin', 'size' => 1, 'kind' => 'pack', 'tier' => 2],
];
lumen_up_assign_tiers($files);
$tierOf = [];
foreach ($files as $f) $tierOf[$f['path']] = $f['tier'];
check('coarsest lod4 -> preview tier', $tierOf['bricks/lod4/c0/pack_00.bin'] === LUMEN_UP_TIER_PREVIEW);
check('lod2 -> mid tier',              $tierOf['bricks/lod2/c0/pack_00.bin'] === LUMEN_UP_TIER_MID);
check('lod0 -> full tier',             $tierOf['bricks/lod0/c0/pack_00.bin'] === LUMEN_UP_TIER_FULL);

// ── 3. Full lifecycle ────────────────────────────────────────────────────────
echo "lifecycle\n";
lumen_up_ensure_dirs();
check('staging root carries its deny-all guard', is_file(lumen_up_root() . '/.htaccess')
    && strpos((string)file_get_contents(lumen_up_root() . '/.htaccess'), 'Require all denied') !== false);

$meta = ['id' => '3d/DS', 'name' => 'DS', 'type' => '3d',
         'dimensions' => ['x' => 64, 'y' => 64, 'z' => 64, 'c' => 1],
         'channels' => [['name' => 'c0']]];
$mb = json_encode($meta);
// Per-level dimensions are load-bearing: the brick loader refuses a manifest
// without them, so the import refuses it too.
$manifest = ['version' => 2, 'brickSize' => 64,
             'levels' => [['level' => 0, 'dimensions' => ['x' => 64, 'y' => 64, 'z' => 64]]],
             'brickTransport' => ['brickToPack' => ['b' => ['url' => 'lod0/c0/pack_00.bin', 'offset' => 0, 'length' => 10]]]];
$nb = json_encode($manifest);
$pack  = str_repeat('X', 10);
$thumb = 'RIFF' . str_repeat('0', 20);

$plan = lumen_up_plan([['type' => '3d', 'folder' => 'DS', 'files' => [
    ['path' => 'metadata.json', 'size' => strlen($mb)],
    ['path' => 'bricks/manifest.json', 'size' => strlen($nb)],
    ['path' => 'bricks/lod0/c0/pack_00.bin', 'size' => strlen($pack)],
    ['path' => 'thumbnail.webp', 'size' => strlen($thumb)],
    ['path' => 'evil.php', 'size' => 5],
]]], LUMEN_UP_DEFAULT_CHUNK);
$d = $plan['datasets'][0];
check('plan rejects evil.php', count($d['rejected']) === 1 && $d['rejected'][0]['path'] === 'evil.php');
check('plan accepts 4 files',  count($d['files']) === 4);
check('plan state = uploading', $d['state'] === LUMEN_UP_STATE_UPLOADING);

$blobs = ['metadata.json' => $mb, 'bricks/manifest.json' => $nb,
          'bricks/lod0/c0/pack_00.bin' => $pack, 'thumbnail.webp' => $thumb];
foreach ($blobs as $rel => $data) {
    [$st, ] = lumen_up_write_chunk('3d', 'DS', $rel, 0, $data, hash('sha256', $data));
    check("chunk $rel", $st === 200);
    [$st, ] = lumen_up_finalize('3d', 'DS', $rel, null);
    check("finalize $rel", $st === 200);
}
$v = lumen_up_validate_dataset('3d', 'DS');
check('validate ok', !empty($v['ok']));
check('state = staged', lumen_up_state_of('3d', 'DS') === LUMEN_UP_STATE_STAGED);

// ── 4. Integrity gates ───────────────────────────────────────────────────────
echo "integrity\n";
// A requested chunk size below the 256 KiB floor is clamped, so the fixture is
// sized off the real floor: 2.5 chunks -> a partial tail, which is the case that
// exercises the last-chunk length arithmetic.
$CS = LUMEN_UP_MIN_CHUNK;
$bigLen = (int)($CS * 2.5);
lumen_up_plan([['type' => '3d', 'folder' => 'DS2', 'files' => [
    ['path' => 'bricks/lod0/c0/pack_00.bin', 'size' => $bigLen],
]]], $CS);
$whole = str_repeat('B', $bigLen);
$c0 = substr($whole, 0, $CS);
[$st, $pl] = lumen_up_write_chunk('3d', 'DS2', 'bricks/lod0/c0/pack_00.bin', 0, $c0, str_repeat('0', 64));
check('tampered chunk refused (422)', $st === 422 && $pl['error'] === 'checksum_mismatch');
[$st, $pl] = lumen_up_write_chunk('3d', 'DS2', 'bricks/lod0/c0/pack_00.bin', 0, 'AAA', hash('sha256', 'AAA'));
check('short chunk refused (400)', $st === 400 && $pl['error'] === 'bad_chunk_length');
[$st, ] = lumen_up_write_chunk('3d', 'DS2', '../../api/admin_credential.json', 0, 'x', hash('sha256', 'x'));
check('traversal refused (400)', $st === 400);
[$st, ] = lumen_up_finalize('3d', 'DS2', 'bricks/lod0/c0/pack_00.bin', null);
check('finalize incomplete refused (409)', $st === 409);

// Out-of-order + resume: send the tail and the head, leave the middle for later.
foreach ([2, 0] as $i) {
    $part = substr($whole, $i * $CS, $CS);
    [$st, ] = lumen_up_write_chunk('3d', 'DS2', 'bricks/lod0/c0/pack_00.bin', $i, $part, hash('sha256', $part));
    check("out-of-order chunk $i", $st === 200);
}
$replan = lumen_up_plan([['type' => '3d', 'folder' => 'DS2', 'files' => [
    ['path' => 'bricks/lod0/c0/pack_00.bin', 'size' => $bigLen]]]], $CS);
check('resume reports only chunk 1 missing', $replan['datasets'][0]['files'][0]['missing'] === [1]);
check('resume reports head+tail received',   $replan['datasets'][0]['files'][0]['received'] === $CS + ($bigLen - 2 * $CS));
$part = substr($whole, $CS, $CS);
lumen_up_write_chunk('3d', 'DS2', 'bricks/lod0/c0/pack_00.bin', 1, $part, hash('sha256', $part));
[$st, ] = lumen_up_finalize('3d', 'DS2', 'bricks/lod0/c0/pack_00.bin', null);
check('finalize after resume', $st === 200);
check('bytes on disk match', file_get_contents(lumen_up_dataset_dir('3d', 'DS2') . '/bricks/lod0/c0/pack_00.bin') === $whole);

// A pack shorter than the manifest claims must block the publish.
$v2 = lumen_up_validate_dataset('3d', 'DS2');
check('DS2 fails validation (no metadata/manifest)', empty($v2['ok']) && in_array('missing_metadata', $v2['errors'], true));

// ── 5. Operator edits survive a re-drop ──────────────────────────────────────
echo "metadata lock\n";
[$st, ] = lumen_up_write_metadata('3d', 'DS', ['name' => 'Renamed by operator']);
check('save metadata', $st === 200);
check('name persisted', (lumen_up_read_metadata('3d', 'DS')['name'] ?? '') === 'Renamed by operator');
$replan = lumen_up_plan([['type' => '3d', 'folder' => 'DS', 'files' => [
    ['path' => 'metadata.json', 'size' => strlen($mb)]]]], LUMEN_UP_DEFAULT_CHUNK);
check('re-drop skips the edited metadata', ($replan['datasets'][0]['files'][0]['skip'] ?? '') === 'locked');
[$st, $pl] = lumen_up_write_chunk('3d', 'DS', 'metadata.json', 0, $mb, hash('sha256', $mb));
check('a re-sent metadata chunk is a no-op', $st === 200 && ($pl['skipped'] ?? '') === 'locked');
check('operator name still intact', (lumen_up_read_metadata('3d', 'DS')['name'] ?? '') === 'Renamed by operator');

// The editor round-trips whatever `get` handed it, computed view fields included.
// Persisting those would leave a PUBLISHED dataset permanently flagged "staging".
lumen_up_write_metadata('3d', 'DS', [
    'name' => 'Renamed by operator', 'staging' => true, 'stagingState' => 'editable',
    'stagingEditable' => true, 'path' => 'staging:3d/DS', 'totalBytes' => 999,
    'receivedBytes' => 999, 'publishedExists' => false, 'expiresInS' => 42, 'key' => '3d/DS',
]);
$onDisk = lumen_up_read_json(lumen_up_dataset_dir('3d', 'DS') . '/metadata.json');
$leaked = array_intersect(LUMEN_UP_COMPUTED, array_keys($onDisk));
check('computed view fields never reach metadata.json', $leaked === []);

// formatVersion describes the files the pipeline produced: a stale draft posting
// another value leaves it as it is (twin: tests/test_upload_staging.py).
$fvPath = lumen_up_dataset_dir('3d', 'DS') . '/metadata.json';
$fvDoc = lumen_up_read_json($fvPath);
$fvDoc['formatVersion'] = 6;
file_put_contents($fvPath, json_encode($fvDoc));
[$st, ] = lumen_up_write_metadata('3d', 'DS', ['name' => 'Renamed by operator', 'formatVersion' => 4]);
check('an edit keeps the pipeline formatVersion', $st === 200
    && (lumen_up_read_json($fvPath)['formatVersion'] ?? null) === 6);

// The editor's view points volume sources at the session-gated blob proxy; saved
// back verbatim they survived publication and answered 401 to every visitor.
$proxy = 'api/upload.php?action=blob&ds=3d%2FDS&path=';
lumen_up_write_metadata('3d', 'DS', ['volumeSources' => [['kind' => 'bricks', 'label' => 'Chunked',
    'path' => $proxy, 'manifestPath' => $proxy . 'bricks/manifest.json']]]);
$src = lumen_up_read_json(lumen_up_dataset_dir('3d', 'DS') . '/metadata.json')['volumeSources'][0] ?? [];
check('proxy volume sources are saved as their DATA_WEB location',
    ($src['path'] ?? '') === 'DATA_WEB/3d/DS' && ($src['manifestPath'] ?? '') === 'DATA_WEB/3d/DS/bricks/manifest.json'
    && ($src['label'] ?? '') === 'Chunked');

// ── 6. Publish ───────────────────────────────────────────────────────────────
echo "publish\n";
[$st, $pl] = lumen_up_publish('3d', 'DS', false, true);
check('publish ok', $st === 200);
check('landed in DATA_WEB', is_file($root . '/DATA_WEB/3d/DS/metadata.json'));
check('published hidden by default', !empty(json_decode((string)file_get_contents($root . '/DATA_WEB/3d/DS/metadata.json'), true)['hidden']));
check('staging dir cleared', !is_dir(lumen_up_staging() . '/3d/DS'));
check('journal cleared', !is_file(lumen_up_journal_path('3d', 'DS')));
[$st, $pl] = lumen_up_publish('3d', 'DS2', false, true);
check('publish refuses an unvalidated dataset', $st === 409 && $pl['error'] === 'validation_failed');

// A manifest the viewer could not mount must be refused at import time, not
// discovered later as a black viewport.
check('manifest without per-level dimensions refused',
    lumen_up_validate_manifest(['levels' => [['level' => 0]]])[1] === 'manifest_level_0_no_dimensions');
check('manifest with a zero axis refused',
    lumen_up_validate_manifest(['levels' => [['level' => 0, 'dimensions' => ['x' => 64, 'y' => 0, 'z' => 64]]]])[1] === 'manifest_level_0_bad_y');
check('a real manifest still passes', lumen_up_validate_manifest($manifest)[0] === true);

// ── 6b. Re-plan semantics + bitmap arithmetic (twins of TestReplan/TestBitmap) ─
echo "re-plan + bitmap\n";
$CS2 = LUMEN_UP_MIN_CHUNK;

// received_bytes must be exact for a short final chunk…
$e = ['size' => $CS2 * 3 + 17, 'chunkSize' => $CS2, 'bits' => lumen_up_bitmap_encode(chr(0b1001))];
check('received exact for a partial tail', lumen_up_received($e) === $CS2 + 17);
check('missing chunks correct', lumen_up_missing($e) === [1, 2]);

// …and unused padding bits must not inflate it.
$e2 = ['size' => $CS2 * 2, 'chunkSize' => $CS2, 'bits' => lumen_up_bitmap_encode(chr(0xFF))];
check('padding bits cannot inflate the count', lumen_up_received($e2) === $CS2 * 2 && lumen_up_missing($e2) === []);
$e3 = ['size' => $CS2 * 2, 'chunkSize' => $CS2, 'bits' => lumen_up_bitmap_encode(chr(0xFE))];
check('a genuinely missing chunk still reads missing', lumen_up_received($e3) === $CS2 && lumen_up_missing($e3) === [0]);

// An unfinished file the drop no longer contains must not block publish forever.
$rp = [['type' => '3d', 'folder' => 'RP', 'files' => [
    ['path' => 'metadata.json', 'size' => strlen($mb)],
    ['path' => 'bricks/manifest.json', 'size' => strlen($nb)],
    ['path' => 'bricks/lod0/c0/pack_00.bin', 'size' => strlen($pack)],
    ['path' => 'bricks/lod9/c0/pack_00.bin', 'size' => 4096],
]]];
lumen_up_plan($rp, LUMEN_UP_DEFAULT_CHUNK);
foreach (['metadata.json' => $mb, 'bricks/manifest.json' => $nb, 'bricks/lod0/c0/pack_00.bin' => $pack] as $rel => $data) {
    lumen_up_write_chunk('3d', 'RP', $rel, 0, $data, hash('sha256', $data));
    lumen_up_finalize('3d', 'RP', $rel, null);
}
$rp2 = $rp; array_pop($rp2[0]['files']);
lumen_up_plan($rp2, LUMEN_UP_DEFAULT_CHUNK);
$j = lumen_up_load_journal('3d', 'RP');
check('unfinished + absent file pruned on re-plan', !isset($j['files']['bricks/lod9/c0/pack_00.bin']));
check('RP now validates', !empty(lumen_up_validate_dataset('3d', 'RP')['ok']));
check('finished files survive a partial re-plan', isset($j['files']['bricks/lod0/c0/pack_00.bin']));

// GC exempts a finished dataset awaiting publication.
$jp = lumen_up_journal_path('3d', 'RP');
$doc = json_decode((string)file_get_contents($jp), true);
$doc['updatedAt'] = '2020-01-01T00:00:00+00:00';
$doc['lastChunkAt'] = '2020-01-01T00:00:00+00:00';
file_put_contents($jp, json_encode($doc));
check('state is staged', lumen_up_state_of('3d', 'RP') === LUMEN_UP_STATE_STAGED);
$g = lumen_up_gc();
check('gc spares a finished dataset', !in_array('3d/RP', $g['removed'], true) && is_dir(lumen_up_dataset_dir('3d', 'RP')));
check('no expiry countdown on a finished dataset', lumen_up_describe('3d', 'RP')['expiresInS'] === null);

// ── 6c. Re-plan at a smaller chunk size (twin of TestRechunkAfterRefusal) ────
// A chunk refused as too large by a proxy makes the client re-plan smaller; the
// recorded size would be refused forever, so an unfinished file is re-expressed
// at the new size, keeping the bytes already stored.
echo "re-plan smaller after a refused chunk\n";
$RC = LUMEN_UP_MIN_CHUNK;
$rcRel = 'bricks/lod0/c0/pack_00.bin';
$planAt = function (string $folder, int $chunk, int $size) use ($rcRel) {
    return lumen_up_plan([['type' => '3d', 'folder' => $folder, 'files' => [['path' => $rcRel, 'size' => $size]]]], $chunk)['datasets'][0]['files'][0];
};
$rcSize = 4 * $RC + 100;
$rcWhole = '';
for ($i = 0; $i < $rcSize; $i++) $rcWhole .= chr(($i * 7) & 0xFF);
$first = $planAt('RC', 2 * $RC, $rcSize);
$head = substr($rcWhole, 0, 2 * $RC);
[$st, ] = lumen_up_write_chunk('3d', 'RC', $rcRel, 0, $head, hash('sha256', $head), $first['fileId']);
check('first chunk at the old size lands', $st === 200);
$again = $planAt('RC', $RC, $rcSize);
check('the smaller size is used, not the recorded one', $again['chunkSize'] === $RC);
check('the stored half is not sent again', $again['missing'] === [2, 3, 4] && $again['received'] === 2 * $RC);
check('a new incarnation of the file', $again['fileId'] !== $first['fileId']);
$old1 = substr($rcWhole, 2 * $RC, 2 * $RC);
[$st, $pl] = lumen_up_write_chunk('3d', 'RC', $rcRel, 1, $old1, hash('sha256', $old1), $first['fileId']);
check('a chunk of the old geometry is refused (409)', $st === 409 && ($pl['error'] ?? '') === 'file_not_planned');
$allOk = true;
foreach ($again['missing'] as $i) {
    $part = substr($rcWhole, $i * $RC, $RC);
    [$st, ] = lumen_up_write_chunk('3d', 'RC', $rcRel, $i, $part, hash('sha256', $part), $again['fileId']);
    $allOk = $allOk && $st === 200;
}
check('the missing chunks land at the new size', $allOk);
[$st, ] = lumen_up_finalize('3d', 'RC', $rcRel, null);
check('the file finalizes', $st === 200);
check('bytes on disk match', file_get_contents(lumen_up_dataset_dir('3d', 'RC') . '/' . $rcRel) === $rcWhole);

$planAt('RZ', 2 * $RC, 3 * $RC);
$z = $planAt('RZ', $RC, 3 * $RC);
check('nothing received: starts over at the smaller size', $z['chunkSize'] === $RC && $z['missing'] === [0, 1, 2] && $z['received'] === 0);
$sameFirst = $planAt('RS', $RC, 3 * $RC);
$same = $planAt('RS', 4 * $RC, 3 * $RC);
check('a same-or-larger request keeps the recorded size', $same['chunkSize'] === $RC && $same['fileId'] === $sameFirst['fileId']);
$smallFirst = $planAt('RT', 4 * $RC, $RC);
$small = $planAt('RT', $RC, $RC);
check('a file no larger than the new size is left alone', $small['chunkSize'] === 4 * $RC && $small['fileId'] === $smallFirst['fileId']);
$nm = lumen_up_rechunked(['size' => 10 * $RC, 'chunkSize' => 3 * $RC, 'bits' => lumen_up_bitmap_encode(chr(0b0101))], 2 * $RC);
check('a non-multiple size keeps only whole new chunks', lumen_up_missing($nm) === [1, 2, 4] && lumen_up_received($nm) === 4 * $RC);

// ── 7. datasets.php must load the staging symbols for EVERY action ───────────
// ?action=list calls lumen_staged_rows() and the id branch needs the
// LUMEN_STAGING_PREFIX constant. Requiring _upload_lib.php only inside that
// branch made a plain ?action=list a PHP fatal — invisible to `php -l`, and
// invisible to any test that only reads the file. Loading datasets.php in library
// mode (as api/catalog.php does) proves the symbols are there before the router runs.
echo "datasets.php symbol loading\n";
copy(__DIR__ . '/../api/_trash_lib.php', $root . '/api/_trash_lib.php');
copy(__DIR__ . '/../api/datasets.php', $root . '/api/datasets.php');
define('LUMEN_DATASETS_LIB', 1);
require_once $root . '/api/datasets.php';
check('LUMEN_STAGING_PREFIX defined', defined('LUMEN_STAGING_PREFIX'));
check('lumen_staged_rows() available', function_exists('lumen_staged_rows'));
check('lumen_staged_dataset() available', function_exists('lumen_staged_dataset'));
check('lumen_staged_rows() runs', is_array(lumen_staged_rows()));

// ── 8. Journal interop with the Python backend ───────────────────────────────
// A journal written by upload_staging.py must resume verbatim here. The fixture
// below is the exact shape that module emits (base64 bitmap, one bit per chunk).
echo "cross-backend journal\n";
lumen_up_ensure_dirs();
@mkdir(lumen_up_staging() . '/3d/PY/bricks/lod0/c0', 0777, true);
file_put_contents(lumen_up_staging() . '/3d/PY/bricks/lod0/c0/pack_00.bin', str_repeat("\0", 24));
file_put_contents(lumen_up_journal_path('3d', 'PY'), json_encode([
    'version' => 1, 'type' => '3d', 'folder' => 'PY',
    'createdAt' => gmdate('Y-m-d\TH:i:s+00:00'), 'updatedAt' => gmdate('Y-m-d\TH:i:s+00:00'),
    'files' => ['bricks/lod0/c0/pack_00.bin' => [
        'size' => 24, 'chunkSize' => 8, 'kind' => 'pack', 'tier' => 3,
        'bits' => base64_encode(chr(0b101)),   // chunks 0 and 2 received, 1 missing
        'done' => false, 'sha' => null,
    ]],
    'rejected' => [], 'metaLocked' => false, 'publishedAt' => null,
]));
// Same file name on both backends, or an import started under Python never
// resumes here: one vocabulary, no alias on either side.
check('journal file name carries the canonical type',
      basename(lumen_up_journal_path('3d', 'PY')) === '3d__PY.json'
      && basename(lumen_up_journal_path('2d', 'WM')) === '2d__WM.json');
$e = lumen_up_load_journal('3d', 'PY')['files']['bricks/lod0/c0/pack_00.bin'];
check('reads a python bitmap: 16 bytes received', lumen_up_received($e) === 16);
check('reads a python bitmap: chunk 1 missing',   lumen_up_missing($e) === [1]);

// ── 9. Large imports: plan and file completion stay cheap ───────────────────
// Twin of TestLargeImportCost in tests/test_upload_staging.py.
echo "large import cost\n";
$n = 20000;
$big = [];
for ($i = 0; $i < $n; $i++) $big[] = ['path' => sprintf('bricks/lod0/c0/pack_%05d.bin', $i), 'size' => 10];
$t0 = microtime(true);
lumen_up_plan([['type' => '3d', 'folder' => 'BIG', 'files' => $big]], LUMEN_UP_DEFAULT_CHUNK);
$elapsed = microtime(true) - $t0;
check(sprintf('plan of %d files is fast (%.1f s)', $n, $elapsed), $elapsed < 15.0);
$bj = lumen_up_load_journal('3d', 'BIG');
$ids = array_map(fn($e) => $e['id'], array_values($bj['files']));
sort($ids);
check('plan ids are unique and contiguous', $ids === range(0, $n - 1));
check('nextId = max(id) + 1', $bj['nextId'] === $n);
lumen_up_plan([['type' => '3d', 'folder' => 'BIG', 'files' => array_merge($big, [['path' => 'bricks/lod0/c0/pack_99999.bin', 'size' => 10]])]], LUMEN_UP_DEFAULT_CHUNK);
$bj = lumen_up_load_journal('3d', 'BIG');
check('a second drop numbers after the first',
      $bj['files']['bricks/lod0/c0/pack_99999.bin']['id'] === $n && $bj['nextId'] === $n + 1);
unset($big, $bj, $ids);

$fd = [];
for ($i = 0; $i < 3; $i++) $fd[] = sprintf('bricks/lod0/c0/pack_%02d.bin', $i);
$planFd = function (string $folder) use ($fd) {
    lumen_up_plan([['type' => '3d', 'folder' => $folder, 'files' => array_map(fn($r) => ['path' => $r, 'size' => 10], $fd)]], LUMEN_UP_DEFAULT_CHUNK);
    foreach ($fd as $r) lumen_up_write_chunk('3d', $folder, $r, 0, str_repeat('X', 10), hash('sha256', str_repeat('X', 10)));
};
$planFd('FD');
$jpFd = lumen_up_journal_path('3d', 'FD');
$before = file_get_contents($jpFd);
$allOk = true;
foreach ($fd as $r) { [$st, ] = lumen_up_finalize('3d', 'FD', $r, str_repeat('ab', 32)); $allOk = $allOk && $st === 200; }
check('file_done of settled files answers 200', $allOk);
check('file_done leaves the journal alone when the log says it all', file_get_contents($jpFd) === $before);
check('the log is kept for the next compaction', is_file(lumen_up_log_path('3d', 'FD')));
$jFd = lumen_up_load_journal('3d', 'FD');
check('a fresh load reads every file done', count(array_filter($fd, fn($r) => !empty($jFd['files'][$r]['done']))) === 3);

$planFd('FC');
lumen_up_finalize('3d', 'FC', $fd[0], null);
// Records naming no planned id are ignored by the fold; they only lengthen it.
for ($i = 0; $i < LUMEN_UP_LOG_COMPACT_RECORDS; $i++) lumen_up_append_log('3d', 'FC', 999999, $i);
[$st, ] = lumen_up_finalize('3d', 'FC', $fd[1], null);
check('file_done with a long log answers 200', $st === 200);
check('file_done compacts a long log', !is_file(lumen_up_log_path('3d', 'FC')));
$onDisk = json_decode((string)file_get_contents(lumen_up_journal_path('3d', 'FC')), true);
check('the compacted journal carries every file done',
      !empty($onDisk['files'][$fd[0]]['done']) && !empty($onDisk['files'][$fd[1]]['done']) && !empty($onDisk['files'][$fd[2]]['done']));

$planFd('FI');
lumen_up_finalize('3d', 'FI', $fd[0], null);
lumen_up_journal_locked('3d', 'FI', function ($j) use ($fd) { $j['files'][$fd[0]]['invalid'] = 'pack_bad'; lumen_up_save_journal($j); return null; });
[$st, ] = lumen_up_finalize('3d', 'FI', $fd[0], null);
$onDisk = json_decode((string)file_get_contents(lumen_up_journal_path('3d', 'FI')), true);
check('clearing an invalid flag is written', $st === 200 && !array_key_exists('invalid', $onDisk['files'][$fd[0]]) && !empty($onDisk['files'][$fd[0]]['done']));

echo $fails === 0 ? "\nALL PASS\n" : "\n$fails FAILURE(S)\n";
exit($fails === 0 ? 0 : 1);
