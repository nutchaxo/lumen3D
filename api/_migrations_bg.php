<?php
/**
 * Lumen3D — background data updates (twin of dataset_migrations.background_*)
 * ===========================================================================
 * Every executor of the Data updates tab is driven by the admin page: the browser computes
 * the units, or the page sends one `unit_run` after the other. Close the page and the
 * conversion pauses. A dataset put in the BACKGROUND QUEUE is advanced by a runner instead:
 *
 *   PHP host     api/migrations-cron.php, called by a scheduled task — the host's cron
 *                (`php …/api/migrations-cron.php`, the CLI has no time limit) or an online
 *                cron service calling `…/api/migrations-cron.php?token=…` every few minutes
 *                (one request's budget per call, the secret link made in the tab);
 *   Python host  a thread of the dev server (the process is long-lived), plus the same link.
 *
 * PHP cannot know whether the host runs scheduled tasks: the runner says so itself. Every run
 * writes a heartbeat; `background.active` = a run started within LUMEN_MIG_BG_ALIVE_S, which is
 * what the tab shows ("you can close this page") or, when no run came by, how to set one up
 * and that the page must stay open meanwhile.
 *
 * A queued dataset goes through every migration it has pending, in the tab's order, on the
 * server executor: plan, `unit_run` slices, `finalize`, then the next one. A failure stops
 * that dataset (state `failed`, its code), never the others. One runner at a time
 * (`.background.lock`); the queue and the heartbeat live in `uploads/migrations/.background.json`
 * (never served, kept by updates), read and written under its lock.
 */
declare(strict_types=1);

const LUMEN_MIG_BG_FILE = '.background.json';
/** A run started within this many seconds = the background runner is active. */
const LUMEN_MIG_BG_ALIVE_S = 1200;
/** Seconds a CLI run works by default (a 10-minute cron leaves the next run its turn). */
const LUMEN_MIG_BG_CLI_SECONDS = 540;
/** Seconds a call of the secret link works, at most (and 5 s under max_execution_time). */
const LUMEN_MIG_BG_HTTP_SECONDS = 25;
/** A finished or failed entry stays listed this long, then leaves the queue. */
const LUMEN_MIG_BG_KEEP_S = 7 * 86400;
/** Longest detail kept for an unexpected failure of a step (its words, file:line and call chain). */
const LUMEN_MIG_BG_DETAIL_MAX = 1500;
/** A dataset whose request PHP killed (memory, time) this many times in a row is set aside. */
const LUMEN_MIG_BG_MAX_DEATHS = 2;

function lumen_mig_bg_path(): string { return lumen_mig_root() . '/' . LUMEN_MIG_BG_FILE; }

function lumen_mig_bg_load(): array {
    $p = lumen_mig_bg_path();
    $d = is_file($p) ? json_decode((string)@file_get_contents($p), true) : null;
    if (!is_array($d)) $d = [];
    $q = [];
    foreach (is_array($d['queue'] ?? null) ? $d['queue'] : [] as $e) {
        if (is_array($e) && is_string($e['dataset'] ?? null)) $q[] = $e;
    }
    return ['version' => 1, 'queue' => $q,
            'tokenHash' => is_string($d['tokenHash'] ?? null) ? $d['tokenHash'] : null,
            'heartbeat' => is_array($d['heartbeat'] ?? null) ? $d['heartbeat'] : null];
}

/** Read, change and write the background file under its lock; returns what $fn returns. */
function lumen_mig_bg_edit(callable $fn) {
    lumen_mig_ensure_dirs();
    $p = lumen_mig_bg_path();
    return lumen_with_lock($p, function () use ($p, $fn) {
        // Held by this request until the edit ends: if PHP kills the request in here, the lock
        // stays held through the shutdown pass, which then must not wait for it (lumen_mig_bg_crash).
        $GLOBALS['lumen_mig_bg_in_edit'] = true;
        try {
            return lumen_mig_bg_write($p, $fn);
        } finally {
            $GLOBALS['lumen_mig_bg_in_edit'] = false;
        }
    });
}

function lumen_mig_bg_write(string $p, callable $fn) {
    $d = lumen_mig_bg_load();
    $r = $fn($d);
    $json = json_encode($d, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($json === false || !lumen_write_file_atomic($p, $json)) throw new LumenMigError('background_write_failed', 500);
    return $r;
}

/**
 * lumen_mig_bg_edit for a shutdown pass, which must never hang: when PHP killed this request
 * inside an edit, the lock is still held by it and nobody else can be in there, so the file is
 * written directly (the dead edit's write is atomic: the file is the old or the new one);
 * otherwise the lock is waited for at most a second. Returns false when it could not write.
 */
function lumen_mig_bg_edit_now(callable $fn): bool {
    $p = lumen_mig_bg_path();
    if (!empty($GLOBALS['lumen_mig_bg_in_edit'])) { lumen_mig_bg_write($p, $fn); return true; }
    lumen_mig_ensure_dirs();
    // An older _admin_lib.php (an update landing file by file): this request does not hold the
    // lock here, so the plain lock cannot be waiting on ourselves.
    if (!function_exists('lumen_with_lock_try')) return (bool)lumen_with_lock($p, function () use ($p, $fn) { lumen_mig_bg_write($p, $fn); return true; });
    return lumen_with_lock_try($p, function () use ($p, $fn) { lumen_mig_bg_write($p, $fn); return true; }, 1.0)[0];
}

/**
 * An exception in words for the operator (dataset_migrations._bg_describe): its class and
 * message, where it was thrown (file:line, file names only), the calls that led there (at
 * most 8, innermost first) and its cause. No argument values: they may hold image bytes.
 */
function lumen_mig_bg_describe(Throwable $e): string {
    // The message is cut on its own, so the location and the calls always fit in the cap.
    $s = get_class($e) . ': ' . lumen_mig_bg_cut($e->getMessage(), 600) . ' (' . basename($e->getFile()) . ':' . $e->getLine() . ')';
    $via = [];
    foreach (array_slice($e->getTrace(), 0, 8) as $f) {
        $fn = (string)($f['class'] ?? '') . (string)($f['type'] ?? '') . (string)($f['function'] ?? '?');
        $via[] = $fn . (isset($f['file']) ? ' ' . basename((string)$f['file']) . ':' . (int)($f['line'] ?? 0) : '');
    }
    if ($via) $s .= ' | via ' . implode(' < ', $via);
    for ($p = $e->getPrevious(), $n = 0; $p !== null && $n < 3; $p = $p->getPrevious(), $n++) {
        $s .= ' | caused by ' . get_class($p) . ': ' . lumen_mig_bg_cut($p->getMessage(), 200) . ' (' . basename($p->getFile()) . ':' . $p->getLine() . ')';
    }
    return $s;
}

/** At most $n bytes of $s, never cutting a UTF-8 character in two (a cut one makes json_encode fail). */
function lumen_mig_bg_cut(string $s, int $n): string {
    if (strlen($s) <= $n) return $s;
    if (function_exists('mb_strcut')) return mb_strcut($s, 0, $n, 'UTF-8');
    return (string)preg_replace('/[\xC0-\xFF][\x80-\xBF]*$/', '', substr($s, 0, $n));
}

/** The error of the last run, when it names $id: queued again or taken out, it no longer applies. */
function lumen_mig_bg_forget_error(array &$d, string $id): void {
    if (($d['heartbeat']['error']['dataset'] ?? null) === $id) $d['heartbeat']['error'] = null;
}

function lumen_mig_bg_time($iso): ?int {
    if (!is_string($iso)) return null;
    $t = strtotime($iso);
    return $t === false ? null : $t;
}

/** The `background` object of status / scan_list: the queue, the last run, whether a runner is active. */
function lumen_mig_bg_view(): array {
    $d = lumen_mig_bg_load();
    $hb = $d['heartbeat'];
    $at = lumen_mig_bg_time($hb['at'] ?? null);
    $ago = $at === null ? null : max(0, time() - $at);
    $script = realpath(__DIR__ . '/migrations-cron.php');
    return [
        'supported' => true,
        'runner' => 'cron',
        'active' => $ago !== null && $ago <= LUMEN_MIG_BG_ALIVE_S,
        'aliveSeconds' => LUMEN_MIG_BG_ALIVE_S,
        'lastRunAgo' => $ago,
        'lastRun' => $hb,
        'tokenSet' => $d['tokenHash'] !== null,
        'cliScript' => $script === false ? null : str_replace('\\', '/', $script),
        'queue' => $d['queue'],
    ];
}

/**
 * The next migration a background run gives dataset $row (the tab's migrationChain): the
 * pending ones in registry order, a job left by an earlier run first.
 */
function lumen_mig_bg_next(array $row): ?string {
    $want = array_flip($row['pending'] ?? []);
    $chain = [];
    foreach (LUMEN_MIGRATIONS as $m) if (isset($want[$m['id']])) $chain[] = $m['id'];
    foreach ($row['pending'] ?? [] as $id) if (!in_array($id, $chain, true)) $chain[] = $id;
    $job = $row['job']['migration'] ?? null;
    if ($job !== null && in_array($job, $chain, true)) return $job;
    return $chain[0] ?? null;
}

/** Queue a dataset: refused when it has nothing to convert or a step the server cannot run. */
function lumen_mig_bg_add($datasetId, bool $keepPrevious = false): array {
    [$type, $folder, $dir] = lumen_mig_resolve($datasetId);
    $id = "$type/$folder";
    $row = lumen_mig_dataset_status($type, $folder, $dir);
    if (!empty($row['problem'])) throw new LumenMigError('not_applicable', 409, (string)$row['problem']);
    if (!$row['pending']) throw new LumenMigError('not_applicable', 409, 'nothing to convert');
    $caps = lumen_mig_capabilities()['migrations'];
    foreach ($row['pending'] as $mid) {
        $mc = $caps[$mid] ?? null;
        if (!$mc || !$mc['available']) throw new LumenMigError('server_unavailable', 409, "$mid: " . implode(',', $mc['reasons'] ?? ['unknown']));
    }
    return lumen_mig_bg_edit(function (array &$d) use ($id, $keepPrevious) {
        $now = lumen_mig_now();
        lumen_mig_bg_forget_error($d, $id);
        foreach ($d['queue'] as $i => $e) {
            if ($e['dataset'] !== $id) continue;
            // Queued again (a retry): back to the queue, its place kept.
            $d['queue'][$i] = ['dataset' => $id, 'keepPrevious' => $keepPrevious, 'addedAt' => $e['addedAt'] ?? $now,
                               'state' => 'queued', 'replan' => true, 'updatedAt' => $now];
            return ['ok' => true, 'queue' => $d['queue']];
        }
        $d['queue'][] = ['dataset' => $id, 'keepPrevious' => $keepPrevious, 'addedAt' => $now, 'state' => 'queued', 'replan' => true, 'updatedAt' => $now];
        return ['ok' => true, 'queue' => $d['queue']];
    });
}

/** Take a dataset out of the queue. Its job, if any, is left as it is: the page can resume it. */
function lumen_mig_bg_remove($datasetId): array {
    $id = is_string($datasetId) ? $datasetId : '';
    return lumen_mig_bg_edit(function (array &$d) use ($id) {
        lumen_mig_bg_forget_error($d, $id);
        $d['queue'] = array_values(array_filter($d['queue'], fn($e) => $e['dataset'] !== $id));
        return ['ok' => true, 'queue' => $d['queue']];
    });
}

/** A new secret for the link an online cron service calls; shown once, only its hash is kept. */
function lumen_mig_bg_token(): array {
    $token = bin2hex(random_bytes(24));
    lumen_mig_bg_edit(function (array &$d) use ($token) { $d['tokenHash'] = hash('sha256', $token); });
    return ['ok' => true, 'token' => $token];
}

function lumen_mig_bg_token_clear(): array {
    lumen_mig_bg_edit(function (array &$d) { $d['tokenHash'] = null; });
    return ['ok' => true];
}

function lumen_mig_bg_token_ok($token): bool {
    if (!is_string($token) || strlen($token) < 32 || strlen($token) > 128) return false;
    $hash = lumen_mig_bg_load()['tokenHash'];
    return $hash !== null && hash_equals($hash, hash('sha256', $token));
}

function lumen_mig_bg_set(string $id, array $fields): void {
    lumen_mig_bg_edit(function (array &$d) use ($id, $fields) {
        foreach ($d['queue'] as $i => $e) {
            if ($e['dataset'] === $id) $d['queue'][$i] = array_merge($e, $fields, ['updatedAt' => lumen_mig_now()]);
        }
    });
}

function lumen_mig_bg_beat(array $fields): void {
    lumen_mig_bg_edit(function (array &$d) use ($fields) { $d['heartbeat'] = array_merge($d['heartbeat'] ?? [], $fields); });
}

/**
 * What stopped a run that could not end on its own — an exception no step handled, or a fatal
 * (PHP out of memory, the host's time limit) — as [code, detail]: `out_of_memory`,
 * `time_limit` or `internal_error`, the detail being PHP's own words (for the log and the
 * console, never the page).
 */
function lumen_mig_bg_classify(string $message): array {
    if (stripos($message, 'Allowed memory size') !== false || stripos($message, 'Out of memory') !== false) return ['out_of_memory', $message];
    if (stripos($message, 'Maximum execution time') !== false) return ['time_limit', $message];
    return ['internal_error', $message];
}

/**
 * Blame the dataset a dead run was on ($d['heartbeat']['current'], inside an edit), as
 * [what became of it]: a death that may not happen again ($killed: PHP's memory or time limit,
 * the host ending the process — the unit resumes at its first missing piece) leaves it queued
 * until the LUMEN_MIG_BG_MAX_DEATHS-th in a row ('retry'), anything else fails it ('failed').
 * Only an entry still queued or running is blamed: one done, failed or taken out meanwhile is
 * left as it is (null).
 */
function lumen_mig_bg_blame(array &$d, string $code, string $detail, bool $killed): ?string {
    $now = lumen_mig_now();
    $cur = $d['heartbeat']['current'] ?? null;
    foreach ($d['queue'] as $i => $e) {
        if ($cur === null || $e['dataset'] !== $cur || !in_array($e['state'] ?? 'queued', ['queued', 'running'], true)) continue;
        $deaths = (int)($e['deaths'] ?? 0) + 1;
        if ($killed && $deaths < LUMEN_MIG_BG_MAX_DEATHS) {
            $d['queue'][$i] = array_merge($e, ['deaths' => $deaths, 'updatedAt' => $now]);
            return 'retry';
        }
        $d['queue'][$i] = array_merge($e, ['state' => 'failed', 'error' => $code, 'detail' => $detail, 'deaths' => $deaths,
                                           'finishedAt' => $now, 'updatedAt' => $now]);
        return 'failed';
    }
    return null;
}

/**
 * Record a run that died: the heartbeat says so (`lastRun.error` {code, detail, dataset,
 * fate}) and the dataset it was on is blamed (lumen_mig_bg_blame). Never throws and never
 * waits long: it runs while PHP is shutting down. Returns [code, detail, fate].
 */
function lumen_mig_bg_crash(string $message, bool $killed): array {
    [$code, $detail] = lumen_mig_bg_classify($message);
    $detail = lumen_mig_bg_cut($detail, 300);
    $fate = null;
    try {
        $ok = lumen_mig_bg_edit_now(function (array &$d) use ($code, $detail, $killed, &$fate) {
            $cur = $d['heartbeat']['current'] ?? null;
            $fate = lumen_mig_bg_blame($d, $code, $detail, $killed);
            $d['heartbeat'] = array_merge($d['heartbeat'] ?? [], ['ended' => lumen_mig_now(), 'current' => null,
                                                                   'error' => ['code' => $code, 'detail' => $detail, 'dataset' => $cur, 'fate' => $fate]]);
        });
        if (!$ok) @error_log('[lumen] background: the run that died could not be recorded (the queue file stayed locked): ' . $detail);
    } catch (Throwable $e) {
        $fate = null;
        @error_log('[lumen] background: could not record a failed run: ' . $e->getMessage());
    }
    return [$code, $detail, $fate];
}

/**
 * One background run: up to $seconds of work on the queue, entry after entry, one step of one
 * migration at a time (plan, a unit_run slice, a finalize slice). Returns what it did. A run
 * that finds another one working returns at once (`busy`); a run with an empty queue still
 * writes its heartbeat — that is how the tab learns that a scheduled task comes by.
 */
function lumen_mig_bg_run(float $seconds, string $mode): array {
    $t0 = microtime(true);
    lumen_mig_ensure_dirs();
    $lock = @fopen(lumen_mig_root() . '/.background.lock', 'c');
    if ($lock === false) throw new LumenMigError('lock_unavailable', 500);
    if (!flock($lock, LOCK_EX | LOCK_NB)) {
        fclose($lock);
        return ['ok' => true, 'busy' => true, 'steps' => []];
    }
    // This request holds the run: a fatal from here on is this run's (the entry point's shutdown
    // pass records it); cleared in the finally, which a fatal never reaches.
    $GLOBALS['lumen_bg_running'] = true;
    $GLOBALS['lumen_bg_crash'] = null;
    $steps = [];
    try {
        lumen_mig_bg_edit(function (array &$d) use ($mode) {
            // The previous run never ended (`current` still set, no `ended`) and its lock is free:
            // the host ended its process without a word (a process memory limit, the OOM killer,
            // php-fpm's request_terminate_timeout). That is a death of the dataset it was on.
            $hb = $d['heartbeat'] ?? [];
            $error = null;
            if (!empty($hb['current']) && empty($hb['ended'])) {
                $detail = 'the previous run stopped without a word: the host ended its process';
                $fate = lumen_mig_bg_blame($d, 'killed', $detail, true);
                $error = ['code' => 'killed', 'detail' => $detail, 'dataset' => $hb['current'], 'fate' => $fate];
            }
            $d['heartbeat'] = array_merge($hb, ['at' => lumen_mig_now(), 'mode' => $mode, 'ended' => null, 'worked' => 0, 'steps' => 0,
                                                 'current' => null, 'error' => $error]);
        });
        // A clock set_time_limit() cannot restart (disabled, refused): a step starts only if the
        // slowest one so far still fits before PHP's deadline, or PHP kills it half done.
        $met = (int)ini_get('max_execution_time');
        $deadline = ($met > 0 && !lumen_mig_time_limit_resettable())
            ? (float)($_SERVER['REQUEST_TIME_FLOAT'] ?? $t0) + $met - LUMEN_MIG_TIME_MARGIN : INF;
        $slowest = 0.0;
        $stalled = [];
        while (microtime(true) - $t0 < $seconds - 1.0) {
            if (microtime(true) + $slowest > $deadline) break;
            $entry = null;
            foreach (lumen_mig_bg_load()['queue'] as $e) {
                if (in_array($e['state'] ?? 'queued', ['queued', 'running'], true) && empty($stalled[$e['dataset']])) { $entry = $e; break; }
            }
            if ($entry === null) break;
            $id = $entry['dataset'];
            $left = $seconds - (microtime(true) - $t0);
            // The dataset this step works on: what a fatal (memory, time) is blamed on afterwards.
            lumen_mig_bg_beat(['current' => $id]);
            $ts = microtime(true);
            try {
                if (defined('LUMEN_MIG_BG_TEST_THROW') || defined('LUMEN_MIG_BG_TEST_FATAL')) lumen_mig_bg_test_hook($id);
                $slice = max(1.0, min((float)LUMEN_MIG_MAX_RUN_S, $left - 2.0, $deadline - microtime(true)));
                $steps[] = lumen_mig_bg_step($id, !empty($entry['keepPrevious']), $slice, $stalled, !empty($entry['replan']));
                // The step ended on its own: the deaths before it were not in a row.
                if (!empty($entry['deaths'])) lumen_mig_bg_set($id, ['deaths' => 0]);
            } catch (LumenMigError $e) {
                lumen_mig_bg_set($id, ['state' => 'failed', 'error' => $e->codeName, 'detail' => $e->detail !== null ? lumen_mig_bg_cut($e->detail, 300) : null,
                                       'finishedAt' => lumen_mig_now()]);
                $steps[] = ['dataset' => $id, 'action' => 'failed', 'error' => $e->codeName];
            } catch (Throwable $e) {
                // Anything else a step throws fails this dataset alone; the run goes on with the others.
                // The detail says where (file:line and the calls that led there): the operator reads it in
                // the Data updates tab, often with no other way into the host (no SFTP, no error log).
                $code = lumen_mig_bg_classify(get_class($e) . ': ' . $e->getMessage())[0];
                $detail = lumen_mig_bg_describe($e);
                @error_log('[lumen] background step of ' . $id . ': ' . $detail);
                lumen_mig_bg_set($id, ['state' => 'failed', 'error' => $code, 'detail' => lumen_mig_bg_cut($detail, LUMEN_MIG_BG_DETAIL_MAX), 'finishedAt' => lumen_mig_now()]);
                $steps[] = ['dataset' => $id, 'action' => 'failed', 'error' => $code];
            }
            $slowest = max($slowest, microtime(true) - $ts);
            lumen_mig_bg_beat(['current' => null]);
        }
        // Finished and failed entries leave the queue a week after they ended.
        lumen_mig_bg_edit(function (array &$d) {
            $d['queue'] = array_values(array_filter($d['queue'], function ($e) {
                $end = lumen_mig_bg_time($e['finishedAt'] ?? null);
                return !in_array($e['state'] ?? '', ['done', 'failed'], true) || $end === null || time() - $end < LUMEN_MIG_BG_KEEP_S;
            }));
        });
    } catch (Throwable $e) {
        // Outside any step (the queue file, the heartbeat): recorded, then told to the caller.
        $GLOBALS['lumen_bg_crash'] = lumen_mig_bg_crash(get_class($e) . ': ' . $e->getMessage(), false);
        throw $e;
    } finally {
        try {
            if (empty($GLOBALS['lumen_bg_crash'])) lumen_mig_bg_beat(['ended' => lumen_mig_now(), 'worked' => round(microtime(true) - $t0, 1), 'steps' => count($steps)]);
        } catch (Throwable $e) {
        }
        // Cleared only now: a fatal in the closing beat above is still this run's.
        $GLOBALS['lumen_bg_running'] = false;
        flock($lock, LOCK_UN);
        fclose($lock);
    }
    return ['ok' => true, 'busy' => false, 'seconds' => round(microtime(true) - $t0, 1), 'steps' => $steps];
}

/** One step on one queued dataset; $stalled collects the datasets a step could not move this run. */
function lumen_mig_bg_step(string $id, bool $keepPrevious, float $slice, array &$stalled, bool $replan = false): array {
    [$type, $folder, $dir] = lumen_mig_resolve($id);
    $row = lumen_mig_dataset_status($type, $folder, $dir);
    if (!empty($row['problem'])) throw new LumenMigError('not_applicable', 409, (string)$row['problem']);
    $mid = lumen_mig_bg_next($row);
    if ($mid === null) {
        lumen_mig_bg_set($id, ['state' => 'done', 'step' => null, 'finishedAt' => lumen_mig_now(), 'formatVersion' => $row['formatVersion']]);
        return ['dataset' => $id, 'action' => 'done'];
    }
    lumen_mig_require_server($mid);
    lumen_mig_bg_set($id, ['state' => 'running', 'step' => $mid, 'error' => null, 'detail' => null, 'replan' => false]);
    $j = lumen_mig_load_journal(lumen_mig_journal_path($type, $folder, $mid));
    $state = $j['state'] ?? null;
    // Queued again by the operator ($replan): plan once more, which keeps the units done and gives
    // the server's units a fresh count of request deaths (journal.attempts) — without it, a unit
    // that died twice answers unit_timeout at once after every retry.
    if ($j === null || $state === 'failed' || ($replan && $state === 'running')) {
        lumen_mig_plan($id, $mid, 0, 1);
        return ['dataset' => $id, 'migration' => $mid, 'action' => 'plan'];
    }
    $s = lumen_mig_summary($j);
    if ($state === 'running' && $s['done'] < $s['total']) {
        $r = lumen_mig_unit_run($id, $mid, $slice);
        if (!$r['processed'] && empty($r['partial']) && $r['done'] <= $s['done']) {
            // Nothing runnable now (a unit another executor holds, a stage still blocked): the
            // next run tries again, the other datasets go on.
            $stalled[$id] = true;
        }
        return ['dataset' => $id, 'migration' => $mid, 'action' => 'units', 'done' => $r['done'], 'total' => $r['total']];
    }
    $keep = $keepPrevious && ($mid === LUMEN_M004 || $mid === LUMEN_M005);
    $f = lumen_mig_finalize($id, $mid, $slice, $keep);
    return ['dataset' => $id, 'migration' => $mid, 'action' => 'finalize', 'complete' => !empty($f['complete'])];
}

/**
 * Test hooks of tests/test_migrations_background.py (constants a test defines, never a host):
 * LUMEN_MIG_BG_TEST_THROW = <dataset>: its step throws; LUMEN_MIG_BG_TEST_FATAL =
 * '<dataset>' (memory exhausted by small allocations, as a real step does), 'big:<dataset>'
 * (one allocation over the limit), 'edit:<dataset>' (memory exhausted inside a write of the
 * background file, its lock held), 'hang:<dataset>' (the step waits: the test kills the process),
 * 'time:<dataset>' / 'edit-time:<dataset>' (PHP's time limit, in the step / inside a write of the
 * background file). A time-limit fatal runs the shutdown pass on every PHP; memory exhaustion
 * does not on PHP 8.1 (PHP exits at once: the next run counts a `killed` death).
 */
function lumen_mig_bg_test_hook(string $id): void {
    if (defined('LUMEN_MIG_BG_TEST_THROW') && LUMEN_MIG_BG_TEST_THROW === $id) throw new RuntimeException('injected failure');
    if (defined('LUMEN_MIG_BG_TEST_THROW') && LUMEN_MIG_BG_TEST_THROW === "long:$id") throw new RuntimeException(str_repeat("\xC3\xA9", 5000));
    if (!defined('LUMEN_MIG_BG_TEST_FATAL')) return;
    $f = (string)LUMEN_MIG_BG_TEST_FATAL;
    if ($f === $id) {
        if (function_exists('ini_set')) @ini_set('memory_limit', (string)(memory_get_usage(true) + (8 << 20)));
        $keep = [];
        while (true) $keep[] = str_repeat('x', 1000) . count($keep);
    }
    if ($f === "big:$id") { if (function_exists('ini_set')) @ini_set('memory_limit', '24M'); $waste = str_repeat('x', 64 << 20); }
    if ($f === "hang:$id") sleep(120);   // the test ends the process from outside
    if ($f === "time:$id") lumen_mig_bg_test_spin();
    if ($f === "edit-time:$id") lumen_mig_bg_edit(function (array &$d) { lumen_mig_bg_test_spin(); });
    if ($f === "edit:$id") {
        lumen_mig_bg_edit(function (array &$d) {
            if (function_exists('ini_set')) @ini_set('memory_limit', (string)(memory_get_usage(true) + (8 << 20)));
            $keep = [];
            while (true) $keep[] = str_repeat('x', 1000) . count($keep);
        });
    }
}

/** Test hook: PHP's time limit kills the request (one second of CPU-bound waiting). */
function lumen_mig_bg_test_spin(): void {
    if (function_exists('set_time_limit')) set_time_limit(1);
    $t = microtime(true);
    while (microtime(true) - $t < 60) { $x = sqrt(2.0); }
}
