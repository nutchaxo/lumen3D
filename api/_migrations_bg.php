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
        $d = lumen_mig_bg_load();
        $r = $fn($d);
        $json = json_encode($d, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if ($json === false || !lumen_write_file_atomic($p, $json)) throw new LumenMigError('background_write_failed', 500);
        return $r;
    });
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
        foreach ($d['queue'] as $i => $e) {
            if ($e['dataset'] !== $id) continue;
            // Queued again (a retry): back to the queue, its place kept.
            $d['queue'][$i] = ['dataset' => $id, 'keepPrevious' => $keepPrevious, 'addedAt' => $e['addedAt'] ?? $now,
                               'state' => 'queued', 'updatedAt' => $now];
            return ['ok' => true, 'queue' => $d['queue']];
        }
        $d['queue'][] = ['dataset' => $id, 'keepPrevious' => $keepPrevious, 'addedAt' => $now, 'state' => 'queued', 'updatedAt' => $now];
        return ['ok' => true, 'queue' => $d['queue']];
    });
}

/** Take a dataset out of the queue. Its job, if any, is left as it is: the page can resume it. */
function lumen_mig_bg_remove($datasetId): array {
    $id = is_string($datasetId) ? $datasetId : '';
    return lumen_mig_bg_edit(function (array &$d) use ($id) {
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
    $steps = [];
    try {
        lumen_mig_bg_beat(['at' => lumen_mig_now(), 'mode' => $mode, 'ended' => null, 'worked' => 0, 'steps' => 0]);
        $stalled = [];
        while (microtime(true) - $t0 < $seconds - 1.0) {
            $entry = null;
            foreach (lumen_mig_bg_load()['queue'] as $e) {
                if (in_array($e['state'] ?? 'queued', ['queued', 'running'], true) && empty($stalled[$e['dataset']])) { $entry = $e; break; }
            }
            if ($entry === null) break;
            $id = $entry['dataset'];
            $left = $seconds - (microtime(true) - $t0);
            try {
                $steps[] = lumen_mig_bg_step($id, !empty($entry['keepPrevious']), max(1.0, min((float)LUMEN_MIG_MAX_RUN_S, $left - 2.0)), $stalled);
            } catch (LumenMigError $e) {
                lumen_mig_bg_set($id, ['state' => 'failed', 'error' => $e->codeName, 'detail' => $e->detail !== null ? substr($e->detail, 0, 300) : null,
                                       'finishedAt' => lumen_mig_now()]);
                $steps[] = ['dataset' => $id, 'action' => 'failed', 'error' => $e->codeName];
            }
        }
        // Finished and failed entries leave the queue a week after they ended.
        lumen_mig_bg_edit(function (array &$d) {
            $d['queue'] = array_values(array_filter($d['queue'], function ($e) {
                $end = lumen_mig_bg_time($e['finishedAt'] ?? null);
                return !in_array($e['state'] ?? '', ['done', 'failed'], true) || $end === null || time() - $end < LUMEN_MIG_BG_KEEP_S;
            }));
        });
    } finally {
        try {
            lumen_mig_bg_beat(['ended' => lumen_mig_now(), 'worked' => round(microtime(true) - $t0, 1), 'steps' => count($steps)]);
        } catch (Throwable $e) {
        }
        flock($lock, LOCK_UN);
        fclose($lock);
    }
    return ['ok' => true, 'busy' => false, 'seconds' => round(microtime(true) - $t0, 1), 'steps' => $steps];
}

/** One step on one queued dataset; $stalled collects the datasets a step could not move this run. */
function lumen_mig_bg_step(string $id, bool $keepPrevious, float $slice, array &$stalled): array {
    [$type, $folder, $dir] = lumen_mig_resolve($id);
    $row = lumen_mig_dataset_status($type, $folder, $dir);
    if (!empty($row['problem'])) throw new LumenMigError('not_applicable', 409, (string)$row['problem']);
    $mid = lumen_mig_bg_next($row);
    if ($mid === null) {
        lumen_mig_bg_set($id, ['state' => 'done', 'step' => null, 'finishedAt' => lumen_mig_now(), 'formatVersion' => $row['formatVersion']]);
        return ['dataset' => $id, 'action' => 'done'];
    }
    lumen_mig_require_server($mid);
    lumen_mig_bg_set($id, ['state' => 'running', 'step' => $mid, 'error' => null, 'detail' => null]);
    $j = lumen_mig_load_journal(lumen_mig_journal_path($type, $folder, $mid));
    $state = $j['state'] ?? null;
    if ($j === null || $state === 'failed') {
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
