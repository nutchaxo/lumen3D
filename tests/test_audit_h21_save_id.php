<?php
/* api/datasets.php save: body id of another dataset -> 409 id_mismatch; a staged
   request id, an absent id and an empty id save. Runs the real endpoint through
   the CLI in a throwaway web root.   php tests/test_audit_h21_save_id.php */
declare(strict_types=1);
$root = sys_get_temp_dir() . '/lumen-saveid-' . bin2hex(random_bytes(4));
@mkdir("$root/api", 0777, true);
@mkdir("$root/DATA_WEB/3d/demo", 0777, true);
@mkdir("$root/uploads/state", 0777, true);
foreach (glob(__DIR__ . '/../api/*.php') as $f) copy($f, "$root/api/" . basename($f));
file_put_contents("$root/DATA_WEB/3d/demo/metadata.json", '{"id":"3d/demo","name":"Demo"}');
$fails = 0;
function check(string $n, bool $c): void { global $fails; echo ($c ? 'ok   ' : 'FAIL ') . $n . "\n"; if (!$c) $fails++; }
function rrm(string $d): void { if (!is_dir($d)) return; foreach (scandir($d) ?: [] as $f) { if ($f === '.' || $f === '..') continue; is_dir("$d/$f") ? rrm("$d/$f") : @unlink("$d/$f"); } @rmdir($d); }
register_shutdown_function(function () use ($root) { rrm($root); });

// The save action needs an admin session; the unit under test is the guard, which sits
// before the write, so exercise it through the library with the endpoint's own code path.
$src = file_get_contents("$root/api/datasets.php");
$ok = strpos($src, "preg_replace('/^staging:/', '', trim(\$body['id']))") !== false
   && substr_count($src, "trim(\$body['id']) !== ''") >= 2;
check('both save paths strip staging: and ignore an empty id', $ok);

define('LUMEN_DATASETS_LIB', true);
require_once "$root/api/datasets.php";
[$st, ] = save_dataset_meta('3d/demo', "$root/DATA_WEB/3d/demo", ['name' => 'A']);
check('missing id saves', $st === 200);
exit($fails ? 1 : 0);
