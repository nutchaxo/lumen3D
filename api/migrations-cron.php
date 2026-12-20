<?php
/**
 * Lumen3D — entry point of the background data updates (api/_migrations_bg.php)
 * =============================================================================
 * Advances the datasets of the Data updates tab's background queue, so a conversion goes on
 * with no admin page open. Called by a scheduled task:
 *
 *   the host's cron, every 10 minutes   php /path/to/api/migrations-cron.php [--seconds=540]
 *   an online cron service, every 5 min GET https://site/…/api/migrations-cron.php?token=<secret>
 *
 * The CLI form works up to --seconds (no time limit there); the link works one request's
 * budget (≤ 25 s, 5 s under max_execution_time) and needs the secret made in the tab (only its
 * hash is stored). Either way a run writes its heartbeat, which is how the tab knows that a
 * scheduled task comes by; with nothing queued a run ends at once. One run at a time.
 */
declare(strict_types=1);
// Guarded: an update copies files one by one, and a run landing mid-copy must not die on a missing prelude.
if (is_file(__DIR__ . '/_bootstrap.php')) require_once __DIR__ . '/_bootstrap.php';

require_once __DIR__ . '/_migrations_lib.php';

// The units hold planes and bricks in memory (as api/migrations.php gives unit_run).
$curMem = lumen_up_ini_bytes((string)ini_get('memory_limit'));
if ($curMem !== 0 && $curMem < 1073741824) @ini_set('memory_limit', '1024M');

if (PHP_SAPI === 'cli') {
    $seconds = (float)LUMEN_MIG_BG_CLI_SECONDS;
    foreach (array_slice($argv ?? [], 1) as $a) {
        if (preg_match('/^--seconds=(\d{1,5})$/D', $a, $m)) $seconds = max(5.0, (float)$m[1]);
    }
    try {
        $r = lumen_mig_bg_run($seconds, 'cli');
    } catch (Throwable $e) {
        fwrite(STDERR, 'migrations-cron: ' . get_class($e) . ': ' . $e->getMessage() . "\n");
        exit(1);
    }
    echo json_encode($r, JSON_UNESCAPED_SLASHES), "\n";
    exit(0);
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET') {
    http_response_code(405);
    echo json_encode(['error' => 'method_not_allowed']);
    exit;
}
if (!lumen_mig_bg_token_ok($_GET['token'] ?? null)) {
    http_response_code(403);
    echo json_encode(['error' => 'bad_token']);
    exit;
}
$met = (int)ini_get('max_execution_time');
$seconds = (float)LUMEN_MIG_BG_HTTP_SECONDS;
if ($met > 0) $seconds = max(3.0, min($seconds, $met - 5.0));
// An online cron service may hang up before the answer: the run still ends its slice cleanly.
ignore_user_abort(true);
try {
    $r = lumen_mig_bg_run($seconds, 'http');
    http_response_code(200);
    echo json_encode($r, JSON_UNESCAPED_SLASHES);
} catch (LumenMigError $e) {
    http_response_code($e->status);
    echo json_encode(lumen_mig_error_payload($e), JSON_UNESCAPED_SLASHES);
}
