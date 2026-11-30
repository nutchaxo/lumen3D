<?php
/* api/datasets.php: save / gallery_delete never mint a dataset folder, and the
   identity written by get/save is the canonical (trimmed) id.
     php tests/test_audit_f05_datasets_ids.php                                   */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-f05-' . bin2hex(random_bytes(4));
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

$ghost = $root . '/DATA_WEB/3d/ghost';
@mkdir($root . '/DATA_WEB/3d', 0777, true);

[$st] = save_dataset_meta('3d/ghost', $ghost, ['name' => 'x']);
check('save on a missing folder answers 404', $st === 404);
@mkdir($ghost, 0777, true);
[$st, $pl] = save_dataset_meta('3d/ghost', $ghost, ['name' => 'x']);
check('save without metadata.json answers 404 and creates none', $st === 404 && ($pl['error'] ?? '') === 'dataset_not_found' && !is_file("$ghost/metadata.json"));
file_put_contents("$ghost/metadata.json", '{broken');
[$st, $pl] = save_dataset_meta('3d/ghost', $ghost, ['name' => 'x']);
check('save over damaged metadata answers 409 and keeps it', $st === 409 && ($pl['code'] ?? '') === 'metadata_unreadable' && file_get_contents("$ghost/metadata.json") === '{broken');
$gone = $root . '/DATA_WEB/3d/gone';
@mkdir($gone, 0777, true);
[$st, $pl] = gallery_delete($gone, 'a.webp');
check('gallery_delete on a missing dataset answers 404 + dataset_not_found', $st === 404 && ($pl['code'] ?? '') === 'dataset_not_found');
[$st, $pl] = gallery_add('3d/gone', $gone, ['raw' => chr(0x89) . 'PNG' . chr(13) . chr(10) . chr(26) . chr(10) . 'xxxx']);
check('gallery_add on a missing metadata answers 404 + dataset_not_found', $st === 404 && ($pl['code'] ?? '') === 'dataset_not_found');
[$st, $pl] = gallery_add('3d/nowhere', $root . '/DATA_WEB/3d/nowhere', ['raw' => 'x']);
check('gallery_add on a missing folder answers 404 + dataset_not_found', $st === 404 && ($pl['code'] ?? '') === 'dataset_not_found');
[$st, $pl] = gallery_delete($ghost, 'a.webp');
check('gallery_delete over damaged metadata answers 409', $st === 409);
unlink("$ghost/metadata.json");
@rmdir($ghost);
check('save creates no folder', !is_dir($ghost));

[$st] = gallery_delete($ghost, 'a.webp');
check('gallery_delete on a missing dataset answers 404', $st === 404);
check('gallery_delete creates no folder', !is_dir($ghost));

$ds = $root . '/DATA_WEB/3d/foo';
@mkdir($ds, 0777, true);
file_put_contents("$ds/metadata.json", '{"name":"foo"}');
$safe = admin_safe_dataset('3d/foo ');
check('gate trims the folder', $safe !== null && $safe[1] === 'foo');
[$st] = save_dataset_meta($safe[0] . '/' . $safe[1], $ds, ['name' => 'x']);
$m = json_decode((string)file_get_contents("$ds/metadata.json"), true);
check('save writes the canonical id', $st === 200 && $m['id'] === '3d/foo' && $m['folderName'] === 'foo');
$g = get_dataset_meta('3d/foo', $ds);
check('get canonical id', $g['id'] === '3d/foo');

// Router-level cases: real requests in child processes.
if (function_exists('proc_open')) {
    $cred = $root . '/cred.json';
    $dw = $root . '/DATA_WEB';
    @mkdir($root . '/.sessions', 0700, true);
    $rec = admin_credential_record('admin', 'correct horse battery');
    file_put_contents($cred, json_encode($rec));
    $stamp = admin_credential_stamp($rec);
    $demo = $dw . '/3d/demo';
    @mkdir($demo, 0777, true);
    $mp = $demo . '/metadata.json';
    $orig = json_encode(['id' => '3d/other', 'type' => '3d', 'name' => 'Demo']);
    file_put_contents($mp, $orig);
    $child = $root . '/child.php';
    file_put_contents($child, "<?php\n"
        . "define('LUMEN_PRIVATE_DIR', " . var_export($root, true) . ");\n"
        . "define('LUMEN_CRED_FILE', " . var_export($cred, true) . ");\n"
        . "define('LUMEN_DATA_WEB', " . var_export($dw, true) . ");\n"
        . '[, $sid, $method, $action, $id, $csrf] = $argv;' . "\n"
        . '$_SERVER["REQUEST_METHOD"] = $method; $_SERVER["REMOTE_ADDR"] = "127.0.0.1";' . "\n"
        . 'if ($csrf !== "") $_SERVER["HTTP_X_CSRF_TOKEN"] = $csrf;' . "\n"
        . '$_GET = ["action" => $action, "id" => $id];' . "\n"
        . 'if ($sid !== "") session_id($sid);' . "\n"
        . 'class BodyWrap { public $context; private $d = ""; private $p = 0; private $real;' . "\n"
        . ' function stream_open($path, $mode, $o, &$op) { if ($path === "php://input") { $this->d = "{\"name\":\"Demo\"}"; return true; }' . "\n"
        . '  stream_wrapper_restore("php"); $this->real = fopen($path, $mode); stream_wrapper_unregister("php"); stream_wrapper_register("php", "BodyWrap"); return $this->real !== false; }' . "\n"
        . ' function stream_read($n) { if ($this->real) return fread($this->real, $n); $r = substr($this->d, $this->p, $n); $this->p += strlen($r); return $r; }' . "\n"
        . ' function stream_write($x) { return $this->real ? fwrite($this->real, $x) : 0; }' . "\n"
        . ' function stream_eof() { return $this->real ? feof($this->real) : $this->p >= strlen($this->d); }' . "\n"
        . ' function stream_stat() { return []; } function stream_close() { if ($this->real) fclose($this->real); } }' . "\n"
        . 'stream_wrapper_unregister("php"); stream_wrapper_register("php", "BodyWrap");' . "\n"
        . 'register_shutdown_function(function () { echo "\n@@STATUS " . (int)http_response_code() . "\n"; });' . "\n"
        . 'require ' . var_export(realpath(__DIR__ . '/../api/datasets.php'), true) . ";\n");
    $run = function (string $sid, string $method, string $action, string $id, string $csrf = '') use ($child): int {
        $p = proc_open([PHP_BINARY, $child, $sid, $method, $action, $id, $csrf],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        if (!is_resource($p)) return 0;
        fclose($pipes[0]);
        $out = (string)stream_get_contents($pipes[1]);
        fclose($pipes[1]); fclose($pipes[2]); proc_close($p);
        return preg_match('/@@STATUS (\d+)\s*$/', $out, $m) ? (int)$m[1] : 0;
    };
    $st = $run('', 'GET', 'list', '');
    check('anonymous list answers 401', $st === 401);
    check('... and leaves a mismatched metadata.json untouched', file_get_contents($mp) === $orig);
    $sid = 'f05' . bin2hex(random_bytes(8));
    file_put_contents($root . '/.sessions/sess_' . $sid,
        'admin_authenticated|' . serialize(true) . 'admin_user|' . serialize('admin') . 'auth_at|' . serialize(time())
        . 'cred_stamp|' . serialize($stamp) . 'csrf|' . serialize('tok'));
    $st = $run($sid, 'POST', 'save', '3d/demo ', 'tok');
    $m = json_decode((string)file_get_contents($mp), true);
    check('authenticated save with a padded id answers 200', $st === 200);
    check('... stores the canonical id and folderName', ($m['id'] ?? null) === '3d/demo' && ($m['folderName'] ?? null) === 'demo');
}

echo $fails ? "\n$fails FAILED\n" : "\nall ok\n";
exit($fails ? 1 : 0);
