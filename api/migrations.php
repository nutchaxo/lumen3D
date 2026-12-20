<?php
/**
 * Lumen3D — dataset migrations API (PHP twin of the dev_server.py route)
 * ======================================================================
 *   GET  ?action=status
 *   GET  ?action=scan_list                      every dataset (id, type, folder) + registry + capability, nothing opened
 *   GET  ?action=scan_rows&datasets=a/b,c/d     up to 16 status rows; ids not reached in the time budget come back in `rest`
 *   POST ?action=plan      { dataset, migration, offset?, limit? }
 *   POST ?action=unit_put&dataset=&migration=&unit=&dry=0|1     RAW body = unit blob
 *   POST ?action=unit_run   { dataset, migration, maxSeconds, dry }
 *   POST ?action=finalize   { dataset, migration, maxSeconds? }   (complete:false ⇒ call again)
 *   POST ?action=finalize   … keepPrevious: true (m004) keeps the v2 tree as bricks.previous/
 *   POST ?action=cancel     { dataset, migration }
 *   POST ?action=drop_previous { dataset }   deletes the kept bricks.previous/
 *   POST ?action=bench      { dataset, units: N, migration? }
 *   POST ?action=unit_inputs { dataset, migration, unit }        what a browser unit reads
 *   POST ?action=unit_inputs_many { dataset, migration, units: [≤ 64 keys] }   m005: the same, in one answer
 *   POST ?action=unit_put_many&dataset=&migration=   RAW body = u32 n, n × {u16 key len, key, u32 len, body}
 *   POST ?action=unit_put_part&dataset=&migration=&unit=&offset=&total=   RAW body = one piece of a unit result
 *   POST ?action=speedtest  { maxSeconds }   server side of the executors' speed test
 *   POST ?action=speedtest_put   RAW body = one converted test batch (dropped)
 *   GET  ?action=speedtest_sample&n=1..16   the test brick repeated n times (octet-stream)
 *   POST ?action=read_ranges { dataset, ranges: [[rel, start, end], …] }   up to 1024 runs of the
 *        dataset's published packs (≤ 32 MiB): u32 count, u32 lengths, bytes
 *   GET  ?action=store_get_many&dataset=&migration=m004-bricks-v3&base=t.k.c&bricks=z.y.x,…
 *        up to 128 stored v3 bricks: u32 count, u32 lengths (0 = absent), bytes
 *   GET  ?action=store_get&dataset=&migration=m004-bricks-v3&brick=t.k.c.z.y.x   one stored
 *        v3 brick (octet-stream), 404 {error:"absent"} when the brick was dropped
 *
 * Contract: DOCS/dataset-migrations/SPEC.md §5; engine: api/_migrations_lib.php.
 * Every action needs the admin session; every POST also the CSRF header. The session
 * lock is released as soon as auth is decided: the browser executor keeps several
 * unit_put requests in flight, and a unit_run holds its request for up to 20 s.
 */
declare(strict_types=1);
// Guarded: an update copies files one by one, and a request landing mid-copy must not die on a missing prelude.
if (is_file(__DIR__ . '/_bootstrap.php')) require_once __DIR__ . '/_bootstrap.php';

require_once __DIR__ . '/_migrations_lib.php';

header('X-Content-Type-Options: nosniff');

admin_session_start();
$authed = admin_is_auth();
$csrfOk = admin_check_csrf();
if (session_status() === PHP_SESSION_ACTIVE) session_write_close();

$action = lumen_str($_GET['action'] ?? null) ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if (!$authed) admin_json_out(['error' => 'Not authenticated'], 401);

if (in_array($action, LUMEN_MIG_WRITE_ACTIONS, true) || in_array($action, LUMEN_MIG_BINARY_POST_ACTIONS, true)) {
    if ($method !== 'POST') admin_json_out(['error' => 'Method not allowed (use POST)'], 405);
    if (!$csrfOk)           admin_json_out(['error' => 'Invalid or missing CSRF token'], 403);
    lumen_mig_ensure_dirs();
} elseif (in_array($action, defined('LUMEN_MIG_READ_ACTIONS') ? LUMEN_MIG_READ_ACTIONS : ['status'], true)) {
    // (An update copies files one by one: this entry point may run beside the previous library.)
    if ($method !== 'GET') admin_json_out(['error' => 'Method not allowed (use GET)'], 405);
    // Once per scan, in its first request: the metadata pass reads one small file per dataset,
    // which every scan_rows would otherwise repeat.
    if ($action !== 'scan_rows') lumen_migrate_dataset_types();
}

// The work that holds a dataset in memory gets the room the integrity check gets: a server unit of
// m005 holds a band of every plane (stage C) or a super-block in five columns, and the status of
// a large timelapse holds its whole level-0 index. A host that refuses the raise keeps its limit.
if (in_array($action, ['unit_run', 'bench', 'finalize', 'status', 'scan_rows'], true)) {
    $curMem = lumen_up_ini_bytes((string)ini_get('memory_limit'));
    if ($curMem !== 0 && $curMem < 1073741824) @ini_set('memory_limit', '1024M');
}

$params = [];
foreach (['dataset', 'datasets', 'migration', 'unit', 'dry', 'offset', 'total'] as $k) {
    $v = lumen_str($_GET[$k] ?? null);
    if ($v !== null) $params[$k] = $v;
}
// unit_put's body is the raw unit blob, streamed by the engine; every other POST is JSON.
$body = ($method === 'POST' && $action !== 'unit_put' && $action !== 'unit_put_many' && $action !== 'unit_put_part' && $action !== 'speedtest_put') ? (lumen_request_json() ?? []) : [];

if (in_array($action, LUMEN_MIG_BINARY_POST_ACTIONS, true)) {
    // A browser unit's input runs in one answer (POST + CSRF, checked above).
    [$status, $type, $data] = lumen_mig_handle_binary($action, $params, $body);
    http_response_code($status);
    header('Content-Type: ' . $type);
    header('Cache-Control: no-store');
    header('Content-Length: ' . strlen((string)$data));
    echo $data;
    exit;
}

if (in_array($action, LUMEN_MIG_BINARY_ACTIONS, true)) {
    if ($method !== 'GET') admin_json_out(['error' => 'Method not allowed (use GET)'], 405);
    foreach (['brick', 'n', 'base', 'bricks'] as $k) {
        $v = lumen_str($_GET[$k] ?? null);
        if ($v !== null) $params[$k] = $v;
    }
    [$status, $type, $data, $file] = lumen_mig_handle_binary($action, $params);
    http_response_code($status);
    header('Content-Type: ' . $type);
    header('Cache-Control: no-store');
    if ($file !== null) {
        header('Content-Length: ' . filesize($file));
        readfile($file);
    } else {
        echo $data;
    }
    exit;
}

switch ($action) {
case 'status': case 'scan_list': case 'scan_rows': case 'plan': case 'unit_put': case 'unit_run': case 'finalize': case 'cancel': case 'bench': case 'unit_inputs':
case 'speedtest': case 'speedtest_put': case 'drop_previous': case 'unit_inputs_many': case 'unit_put_many': case 'unit_put_part':
case 'bg_add': case 'bg_remove': case 'bg_token': case 'bg_token_clear':
    $t0 = microtime(true);
    [$status, $payload] = lumen_mig_handle($action, $params, $body);
    // The total and the slowest datasets: what a slow tab (status, or a scan's rows) is diagnosed from in the network panel.
    if ($action === 'status' || $action === 'scan_rows') header('Server-Timing: ' . lumen_mig_status_server_timing((microtime(true) - $t0) * 1000));
    admin_json_out($payload, $status);
}

admin_json_out(['error' => 'unknown_action'], 400);
