<?php
/* CLI driver of the PHP migrations engine for the cross-backend tests
   (tests/test_mig_php_parity.py). Not a test itself.
     php tests/mig_php_driver.php <request.json>
   request: { dataWeb, uploads, private, zeroBudgetFloor?, execLimit?, scanBudget?, defines?, ops: [ {op, …} ] } → prints a JSON list
   (execLimit: max_execution_time as the engine sees it, LUMEN_MIG_EXEC_LIMIT):
     {op:'handle', action, params?, body?, rawFile?}   → [status, payload]
     {op:'unit_tiles', dataset, unit}                  → {z: base64 PNG} (server executor)
     {op:'caps'}                                       → lumen_mig_capabilities()
     {op:'binary', action, params, body?}                   → [status, type, base64 body]
     {op:'unit_result', dataset, migration, unit, part?} → {result: {name: base64}, bytesRead} (server executor, nothing
                                                        stored; part 0..7 = one m004 octant)
     {op:'bg_run', seconds, mode}                      → lumen_mig_bg_run() (the cron entry point's run)
     {op:'bg_view'}                                    → lumen_mig_bg_view()
     {op:'bg_crash', message, killed}                  → lumen_mig_bg_crash() (the shutdown pass's record)
     {op:'peak'}                                       → memory_get_peak_usage() so far      */
declare(strict_types=1);

$req = json_decode((string)file_get_contents($argv[1]), true);
define('LUMEN_DATA_WEB', $req['dataWeb']);
define('LUMEN_UPLOADS_DIR', $req['uploads']);
define('LUMEN_PRIVATE_DIR', $req['private']);
if (!empty($req['zeroBudgetFloor'])) define('LUMEN_MIG_BUDGET_FLOOR', 0);
if (isset($req['execLimit'])) define('LUMEN_MIG_EXEC_LIMIT', (int)$req['execLimit']);
if (isset($req['scanBudget'])) $GLOBALS['lumen_mig_scan_budget'] = (float)$req['scanBudget'];   // scan_rows time budget (s)
// Test hooks of the background runner only (api/_migrations_bg.php: LUMEN_MIG_BG_TEST_*).
foreach (($req['defines'] ?? []) as $k => $v) if (is_string($k) && strpos($k, 'LUMEN_MIG_BG_TEST_') === 0) define($k, $v);
@mkdir($req['private'], 0777, true);
require __DIR__ . '/../api/_migrations_lib.php';

$out = [];
foreach ($req['ops'] as $op) {
    switch ($op['op']) {
        case 'handle':
            $raw = isset($op['rawFile']) ? (string)file_get_contents($op['rawFile']) : null;
            $out[] = lumen_mig_handle($op['action'], $op['params'] ?? [], $op['body'] ?? [], $raw);
            break;
        case 'unit_tiles':
            [$tiles, $read] = lumen_mig_process_unit(lumen_mig_plan_for($op['dataset']), lumen_mig_parse_key($op['unit']));
            $enc = [];
            foreach ($tiles as $z => $png) $enc[(string)$z] = base64_encode($png);
            $out[] = ['tiles' => (object)$enc, 'bytesRead' => $read];
            break;
        case 'caps':
            $out[] = lumen_mig_capabilities();
            break;
        case 'binary':
            [$st, $type, $data, $file] = lumen_mig_handle_binary($op['action'], $op['params'] ?? [], $op['body'] ?? []);
            $out[] = [$st, $type, base64_encode($file !== null ? (string)file_get_contents($file) : (string)$data)];
            break;
        case 'unit_result':
            $plan = lumen_mig_plan_for($op['dataset']);
            $us = lumen_mig_unitset($plan, $op['migration']);
            $unit = lumen_mig_parse_key_for($op['migration'], $op['unit']);
            $store = lumen_mig_store_dir($plan['type'], $plan['folder'], $op['migration']);
            if (isset($op['part'])) [$res, $read] = lumen_mig_process_unit_m004($plan, $us, $unit, $store, (int)$op['part']);
            else [$res, $read] = lumen_mig_process_any($plan, $us, $unit, $op['unit'], $store);
            $enc = [];
            foreach (is_array($res) ? $res : ['tile' => $res] as $k => $v) if ($v !== null) $enc[(string)$k] = base64_encode($v);
            $out[] = ['result' => (object)$enc, 'bytesRead' => $read];
            break;
        case 'bg_run':
            // A background run as api/migrations-cron.php makes it ({seconds, mode}).
            $out[] = lumen_mig_bg_run((float)($op['seconds'] ?? 25), (string)($op['mode'] ?? 'cli'));
            break;
        case 'bg_view':
            $out[] = lumen_mig_bg_view();
            break;
        case 'bg_crash':
            $out[] = lumen_mig_bg_crash((string)$op['message'], !empty($op['killed']));
            break;
        case 'peak':
            $out[] = ['peak' => memory_get_peak_usage(), 'limit' => ini_get('memory_limit')];
            break;
        default:
            $out[] = ['error' => 'unknown op'];
    }
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
