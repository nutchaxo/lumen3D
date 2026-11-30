<?php
// lumen_up_validate_manifest_v5 refuses a level voxelSize that is not a positive finite number.
$php = PHP_BINARY;
$root = dirname(__DIR__);
if (!is_file("$root/api/_upload_lib.php")) { echo "SKIP no upload lib\n"; exit(0); }
require_once "$root/api/_admin_lib.php";
require_once "$root/api/_upload_lib.php";
$fail = 0;
foreach ([['x' => 0, 'y' => 1, 'z' => 1], ['x' => '1', 'y' => 1, 'z' => 1], ['x' => 1, 'y' => 1], [1, 1, 1]] as $bad) {
    $man = ['version' => 5, 'channels' => 1, 'brickSize' => 64, 'apron' => 1,
        'levels' => [['level' => 0, 'dimensions' => ['x' => 1, 'y' => 1, 'z' => 1], 'gridSize' => ['x' => 1, 'y' => 1, 'z' => 1], 'voxelSize' => $bad]]];
    [$ok, $why] = lumen_up_validate_manifest_v5($man);
    if ($ok !== false || $why !== 'manifest_level_0_bad_voxelSize') { $fail++; echo "FAIL " . json_encode($bad) . " => " . json_encode([$ok, $why]) . "\n"; }
}
echo $fail ? "FAILED\n" : "OK\n";
exit($fail ? 1 : 0);
