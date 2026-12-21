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

/**
 * Whatever stops this script — an exception anywhere, a fatal (memory, time, a missing
 * function), before or after the token check — the answer says why: {"error":"internal_error",
 * "reason":"<PHP's words> (<file>:<line>)"}, or {"error":"run_failed","code","fate","reason"}
 * for a run that died (recorded first: lumen_mig_bg_crash). Installed before the library is
 * loaded, so an error in loading it is told too; api/_bootstrap.php's own answer then stays out
 * of the way. The address is public, so the server's folders are cut out of the words
 * (lumen_cron_redact, twin of dev_server._cron_redact; vector tests/cron-reason-vector.json).
 */

/** Folders of this server: their names may tell a user or a host, they never reach an answer. */
function lumen_cron_roots(): array {
    $roots = [dirname(__DIR__), __DIR__, sys_get_temp_dir(), (string)($_SERVER['DOCUMENT_ROOT'] ?? ''), (string)getenv('HOME')];
    foreach (['LUMEN_DATA_WEB', 'LUMEN_UPLOADS_DIR', 'LUMEN_PRIVATE_DIR', 'LUMEN_CONFIG_DIR'] as $c) if (defined($c)) $roots[] = (string)constant($c);
    foreach (['open_basedir', 'include_path'] as $k) foreach (explode(PATH_SEPARATOR, (string)ini_get($k)) as $r) $roots[] = $r;
    foreach ($roots as $r) { $real = $r !== '' ? @realpath($r) : false; if (is_string($real)) $roots[] = $real; }
    return $roots;
}

/**
 * $text with every server path cut: the folder lists PHP adds (include_path, open_basedir), the
 * known folders ($roots, in each spelling a message may carry: / or \, doubled \\ of a repr, the
 * \/ of JSON) with the separator after them, then any other absolute path, quoted (spaces
 * allowed) or not, down to its file name.
 */
function lumen_cron_redact(string $text, ?array $roots = null): string {
    $text = lumen_cron_cut($text, 2000);
    $text = (string)preg_replace("/\\s*\\(include_path='[^']*'\\)/", '', $text);
    $text = (string)preg_replace('/allowed path\\(s\\): \\([^)]*\\)/', 'allowed path(s): (…)', $text);
    // Where a path may start: the start, a space, an opening bracket or quote, = : ; , < | `.
    $at = '(?<![^\\s(\\[=:;,<|`\'"])';
    $forms = [];
    foreach ($roots ?? lumen_cron_roots() as $r) {
        $r = rtrim(str_replace('\\', '/', (string)$r), '/');
        if (strlen($r) < 3 || !preg_match('#^(?:[A-Za-z]:)?/#', $r)) continue;   // absolute folders only
        foreach ([$r, str_replace('/', '\\', $r), str_replace('/', '\\\\', $r), str_replace('/', '\\/', $r)] as $f) $forms[$f] = strlen($f);
    }
    uksort($forms, function ($a, $b) use ($forms) { return $forms[$b] <=> $forms[$a] ?: strcmp($a, $b); });
    foreach (array_keys($forms) as $f) {
        $q = preg_quote((string)$f, '#');
        $text = (string)preg_replace('#' . $at . $q . '[\\\\/]+#i', '', $text);
        $text = (string)preg_replace('#' . $at . $q . '(?![\\w~-]|\\.\\w)#i', '…', $text);
    }
    // A quoted absolute path with at least one folder, down to its file name. "…" may hold an
    // apostrophe (Python quotes such a path so); in '…' an apostrophe inside a name is kept.
    $start = '(?:[A-Za-z]:|\\w+://|~)?[\\\\/]';
    // Possessive (*+): linear on any text. A path needs a second separator (a folder), checked here.
    $name = function ($m) {
        return preg_match_all('#[\\\\/]#', $m[2]) < 2 ? $m[0] : $m[1] . preg_replace('#^.*[\\\\/]#s', '', $m[2]) . $m[3];
    };
    $text = (string)preg_replace_callback('#(")(' . $start . '[^"\\n]*+)(")#', $name, $text);
    $sq = "(?:[^'\\n]|'(?![\\s),:;\\]}]|$))";
    $text = (string)preg_replace_callback("#(')(" . $start . $sq . "*+)(')(?=[\\s),:;\\]}]|$)#", $name, $text);
    // Unquoted: a folder name may hold spaces (C:\Program Files\…), the file name, last, may not.
    $dir = '[^\\\\/\\n:\'"()\\[\\]<>|;,=`]+';
    $seg = '[^\\\\/\\s:\'"()\\[\\]<>|;,=`]+';
    return (string)preg_replace('#' . $at . '(?:[A-Za-z]:|\\w+://|~)?(?:[\\\\/]+' . $dir . ')+[\\\\/]+(' . $seg . ')(?!' . substr($seg, 0, -1) . ')#', '$1', $text);
}

/** At most $n bytes of $s, never cutting a UTF-8 character in two (json_encode would refuse it). */
function lumen_cron_cut(string $s, int $n): string {
    if (strlen($s) <= $n) return $s;
    if (function_exists('mb_strcut')) return mb_strcut($s, 0, $n, 'UTF-8');
    return (string)preg_replace('/[\\xC0-\\xFF][\\x80-\\xBF]*$/', '', substr($s, 0, $n));
}

/** The reason told to the caller: PHP's words, redacted, and where they come from. */
function lumen_cron_reason(string $message, $file = null, $line = null): string {
    $r = lumen_cron_redact($message);
    if (is_string($file) && $file !== '') $r .= ' (' . basename($file) . (is_int($line) && $line > 0 ? ':' . $line : '') . ')';
    return lumen_cron_cut($r, 400);
}

if (defined('LUMEN_CRON_REASON_ONLY')) return;   // tests/test_cron_reason.py: the functions above, nothing run

/** Every answer: never false for a cut or stray UTF-8 byte (an empty body would say nothing). */
const LUMEN_CRON_JSON = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE;

function lumen_cron_answer(int $status, array $payload): void {
    $GLOBALS['lumen_fatal_answered'] = true;
    if (PHP_SAPI === 'cli') { fwrite(STDERR, 'migrations-cron: ' . json_encode($payload, LUMEN_CRON_JSON) . "\n"); return; }
    if (headers_sent()) return;
    while (ob_get_level() > 0) @ob_end_clean();
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, LUMEN_CRON_JSON);
}

/**
 * The answer for whatever stopped the script ($reason, redacted). A run that recorded its own
 * failure (an exception: lumen_bg_crash) or that holds the run lock when PHP killed it ($killed:
 * memory, time — lumen_bg_running is still set, its finally never ran) is a `run_failed`.
 */
function lumen_cron_died(string $reason, bool $killed): void {
    @error_log('[lumen] migrations-cron: ' . $reason);
    $crash = $GLOBALS['lumen_bg_crash'] ?? null;
    if (!$crash && !empty($GLOBALS['lumen_bg_running']) && function_exists('lumen_mig_bg_crash')) {
        if (PHP_SAPI !== 'cli' && !headers_sent()) {
            // Staged first: if recording dies in turn (PHP then runs no further shutdown code),
            // this is what PHP sends — a 500 with the reason, never an empty 200.
            while (ob_get_level() > 0) @ob_end_clean();
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
            header('Cache-Control: no-store');
            ob_start();
            echo json_encode(['error' => 'internal_error', 'reason' => $reason], LUMEN_CRON_JSON);
        }
        $GLOBALS['lumen_bg_running'] = false;
        $crash = lumen_mig_bg_crash($reason, $killed);
    }
    if ($crash) {
        lumen_cron_answer(500, ['error' => 'run_failed', 'code' => $crash[0], 'fate' => $crash[2] ?? null, 'reason' => $reason]);
        return;
    }
    lumen_cron_answer(500, ['error' => 'internal_error', 'reason' => $reason]);
}

// Room to record a run PHP killed for memory: freed by the shutdown pass before it writes.
$GLOBALS['lumen_cron_reserve'] = str_repeat('x', 1 << 20);
if (PHP_SAPI !== 'cli') {
    // PHP's own error page must never be the answer: it carries the server's folders and a 200.
    // The safety net turns display_errors off where ini_set exists; where it does not and the
    // host displays errors, they are not reported at all (error_get_last() still sees a fatal,
    // which the shutdown pass answers and logs itself). Stray output goes to a buffer that every
    // answer discards.
    if (function_exists('ini_set')) @ini_set('display_errors', '0');
    $shown = strtolower(trim((string)ini_get('display_errors')));
    if ($shown !== '' && $shown !== '0' && $shown !== 'off' && $shown !== 'stderr' && $shown !== 'false' && $shown !== 'no' && function_exists('error_reporting')) error_reporting(0);
    ob_start();
}
set_exception_handler(function (Throwable $e) {
    lumen_cron_died(lumen_cron_reason(get_class($e) . ': ' . $e->getMessage(), $e->getFile(), $e->getLine()), false);
    if (PHP_SAPI === 'cli') exit(1);
});
register_shutdown_function(function () {
    $e = error_get_last();
    if (!$e || !in_array($e['type'], [E_ERROR, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR, E_PARSE], true)) return;
    if (!empty($GLOBALS['lumen_fatal_answered'])) return;
    unset($GLOBALS['lumen_cron_reserve'], $GLOBALS['lumen_net_reserve']);
    if (function_exists('ini_set') && (string)ini_get('memory_limit') !== '-1') @ini_set('memory_limit', (string)(memory_get_usage(true) + (32 << 20)));
    lumen_cron_died(lumen_cron_reason((string)$e['message'], $e['file'] ?? null, $e['line'] ?? null), true);
});

require_once __DIR__ . '/_migrations_lib.php';
// This file is new in 1.101.0: if PHP still runs an older copy of the library (an update landing
// file by file, a stale opcache), the runner is loaded here directly; without it, say so.
if (!function_exists('lumen_mig_bg_run') && is_file(__DIR__ . '/_migrations_bg.php')) require_once __DIR__ . '/_migrations_bg.php';
$lumenBgReady = function_exists('lumen_mig_bg_run') && function_exists('lumen_mig_bg_token_ok') && function_exists('lumen_mig_bg_crash');

/** A refusal of the engine, its detail redacted like any reason (it may carry a path). */
function lumen_cron_error_payload(LumenMigError $e): array {
    $p = lumen_mig_error_payload($e);
    if (isset($p['detail']) && is_string($p['detail'])) $p['detail'] = lumen_cron_redact($p['detail']);
    return $p;
}

// The units hold planes and bricks in memory (as api/migrations.php gives unit_run).
$curMem = lumen_up_ini_bytes((string)ini_get('memory_limit'));
if ($curMem !== 0 && $curMem < 1073741824 && function_exists('ini_set')) @ini_set('memory_limit', '1024M');


if (PHP_SAPI === 'cli') {
    if (!$lumenBgReady) {
        fwrite(STDERR, "migrations-cron: the background runner is not installed (api/_migrations_bg.php is missing or not loaded): install the update again.\n");
        exit(1);
    }
    $seconds = (float)LUMEN_MIG_BG_CLI_SECONDS;
    foreach (array_slice($argv ?? [], 1) as $a) {
        if (preg_match('/^--seconds=(\d{1,5})$/D', $a, $m)) $seconds = max(5.0, (float)$m[1]);
    }
    try {
        $r = lumen_mig_bg_run($seconds, 'cli');
    } catch (LumenMigError $e) {
        fwrite(STDERR, 'migrations-cron: ' . json_encode(lumen_cron_error_payload($e), LUMEN_CRON_JSON) . "\n");
        exit(1);
    } catch (Throwable $e) {
        lumen_cron_died(lumen_cron_reason(get_class($e) . ': ' . $e->getMessage(), $e->getFile(), $e->getLine()), false);
        exit(1);
    }
    echo json_encode($r, LUMEN_CRON_JSON), "\n";
    exit(0);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET') {
    lumen_cron_answer(405, ['error' => 'method_not_allowed']);
    exit;
}
if (!$lumenBgReady) {
    // Nothing secret in this answer: the address cannot work until the update is complete.
    lumen_cron_answer(503, ['error' => 'not_installed', 'detail' => 'the background runner of the data updates is missing on this server: install the update again']);
    exit;
}
// Test hooks (tests/test_migrations_background.py): an error before the token check.
if (defined('LUMEN_MIG_CRON_TEST_THROW')) throw new RuntimeException('injected before the token check in ' . __FILE__);
if (defined('LUMEN_MIG_CRON_TEST_FATAL')) {
    if (LUMEN_MIG_CRON_TEST_FATAL === 'time') {
        set_time_limit(1);
        $t = microtime(true);
        while (microtime(true) - $t < 60) { $x = sqrt(2.0); }
    }
    if (function_exists('ini_set')) @ini_set('memory_limit', '24M');
    $lumenWaste = str_repeat('x', 64 << 20);
}
if (!lumen_mig_bg_token_ok($_GET['token'] ?? null)) {
    lumen_cron_answer(403, ['error' => 'bad_token']);
    exit;
}
$met = (int)ini_get('max_execution_time');
$seconds = (float)LUMEN_MIG_BG_HTTP_SECONDS;
if ($met > 0) $seconds = max(3.0, min($seconds, $met - 5.0));
// An online cron service may hang up before the answer: the run still ends its slice cleanly
// (where the host allows it; some disable the function).
if (function_exists('ignore_user_abort')) @ignore_user_abort(true);
try {
    $r = lumen_mig_bg_run($seconds, 'http');
    lumen_cron_answer(200, $r);
} catch (LumenMigError $e) {
    lumen_cron_answer($e->status, lumen_cron_error_payload($e));
} catch (Throwable $e) {
    // The token holder (the cron service, the operator's NAS) gets the reason; the log too.
    lumen_cron_died(lumen_cron_reason(get_class($e) . ': ' . $e->getMessage(), $e->getFile(), $e->getLine()), false);
}
