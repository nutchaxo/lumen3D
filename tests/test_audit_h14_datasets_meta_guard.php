<?php
/* api/datasets.php: a save never creates a dataset, and the gallery writers and the
   save refuse an unreadable metadata.json without touching the folder.
     php tests/test_audit_h14_datasets_meta_guard.php                              */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-h14-' . bin2hex(random_bytes(4));
define('LUMEN_PRIVATE_DIR', $root);
define('LUMEN_DATASETS_LIB', true);
require_once __DIR__ . '/../api/datasets.php';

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

$ds = $root . '/DATA_WEB/3d/demo';
@mkdir($ds, 0777, true);

echo "save on a missing folder\n";
$missing = $root . '/DATA_WEB/3d/ghost';
[$st] = save_dataset_meta('3d/ghost', $missing, ['name' => 'x']);
check('404', $st === 404);
check('nothing created', !file_exists($missing));
@mkdir($missing, 0777, true);
[$st] = save_dataset_meta('3d/ghost', $missing, ['name' => 'x']);
check('404 without metadata.json', $st === 404 && !is_file("$missing/metadata.json"));

echo "unreadable metadata\n";
$png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
foreach (['{"name": ', "\xEF\xBB\xBF" . '{"name":"bom"'] as $bad) {
    file_put_contents("$ds/metadata.json", $bad);
    [$st, $pl] = save_dataset_meta('3d/demo', $ds, ['upsideDown' => true]);
    check('save 409', $st === 409 && ($pl['code'] ?? '') === 'metadata_unreadable');
    [$st] = gallery_add('3d/demo', $ds, ['raw' => $png, 'filename' => 'a']);
    check('gallery_add 409, no image written', $st === 409 && !is_dir("$ds/gallery"));
    @mkdir("$ds/gallery", 0777, true);
    file_put_contents("$ds/gallery/b.png", $png);
    [$st] = gallery_delete($ds, 'b.png');
    check('gallery_delete 409, image kept', $st === 409 && is_file("$ds/gallery/b.png"));
    check('file bytes unchanged', file_get_contents("$ds/metadata.json") === $bad);
    rrm("$ds/gallery");
}

echo "BOM metadata is readable, {} too\n";
file_put_contents("$ds/metadata.json", "\xEF\xBB\xBF" . '{"name":"bom"}');
[$st, $pl] = save_dataset_meta('3d/demo', $ds, ['stage' => 'E8']);
check('BOM save 200', $st === 200);
file_put_contents("$ds/metadata.json", '{}');
[$st] = save_dataset_meta('3d/demo', $ds, ['stage' => 'E8']);
check('{} save 200', $st === 200);

echo "list keeps an unreadable row\n";
file_put_contents("$ds/metadata.json", '{"name": ');
$GLOBALS['DATA_WEB'] = $root . '/DATA_WEB';
$row = null;
foreach (list_datasets() as $r) if ($r['id'] === '3d/demo') $row = $r;
check('row listed with metadataError', $row !== null && ($row['metadataError'] ?? '') === 'unreadable' && $row['configured'] === false);

echo $fails ? "\n$fails FAILED\n" : "\nall ok\n";
exit($fails ? 1 : 0);
