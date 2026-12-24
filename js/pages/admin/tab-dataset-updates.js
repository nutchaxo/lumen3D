/**
 * Admin SPA — Data updates (dataset migrations)
 * =============================================
 * Brings published datasets up to the platform's current data format, like a software
 * update: every dataset carries a `formatVersion`, the server lists the migrations each
 * one still needs, and this tab applies them (DOCS/dataset-migrations/SPEC.md §6, §9, §13.5)
 * with one of two executors:
 *
 *   A. this browser: js/workers/migration-worker.js reads the published data, converts it
 *      with the migration's handler and uploads the result unit by unit;
 *   B. the server: the tab drives a loop of bounded `unit_run` calls.
 *
 * The executor is chosen PER DATASET, before it starts, and is fixed while it runs. Each
 * executor has its own queue (a `Runner` lane), so a dataset given to the browser and another
 * given to the server are converted at the same time. Every browser-run step, whichever lane
 * it belongs to, goes through ONE worker pool: this browser's share of the host's connections
 * and of its own memory is fixed, however many lanes run. A step the chosen executor cannot run
 * (the server says so per migration in `status.server.migrations`, the browser by the
 * handler's probe) goes to the other one, inside the same lane: a dataset's steps stay in order.
 *
 * The speed test converts the same synthetic block (js/migrations/speedtest-brick.webp) on
 * both executors at once for 5 seconds; its winner is the default executor of every dataset
 * the operator has not set.
 *
 * Both executors write the same server journal, so a job survives a reload or a pause. The
 * tab must stay open (a shared host has no background worker): leaving it, or closing the
 * page, pauses every lane.
 *
 * Generic: nothing below knows a particular migration — titles and descriptions come from
 * the registry the server returns, and the worker loads js/migrations/<id>.js by id.
 */

'use strict';

import { Utils, I18n, t as _t, escHtml, apiFetchStatus, getCsrf, toast, el, refreshIcons, storageGet, storageSet } from './shared.js';
import {
  API_MIGRATIONS, createApi, Runner, WorkerPool, buildQueue, migrationChain, remainingUnits, workProgress, serverCapability,
  runSpeedtest, speedtestScores, SPEEDTEST_SECONDS, netGovernor,
} from './migration-runner.js';
import { TabCoordinator } from './migration-tabs.js';
import { runScan, placeRow, keepListed, scanEta } from './dupd-scan.js';

const V = (() => { try { return new URL(import.meta.url).search; } catch (_) { return ''; } })();
const TAB_ID = 'dataset-updates';
const EXECS = ['browser', 'server'];
const DS_EXEC_KEY = 'lumen-dupd-ds-executor';   // { datasetId: 'browser' | 'server' }
const SPEED_KEY = 'lumen-dupd-speedtest';       // the last speed test
const LOG_KEY = 'lumen-dupd-log';
const KEEP_PREV_KEY = 'lumen-dupd-keep-previous';  // '1' = a 3 → 4 update keeps the v2 bricks
// Two entries per dataset (one per step): a whole catalogue must fit, or the count stops moving.
const LOG_MAX = 1000;
// The speed test's block needs WebP decode + zlib on the server: m002's capability.
const SPEEDTEST_SERVER_MIGRATION = 'm002-planes';

// The English fallback must interpolate too: a key missing from lang/*.json still has to read
// "3 to update", not "{n} to update".
function t(key, def, params) {
  const s = _t(key, def, params);
  return params ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : s;
}

// Every request of this tab (status, plan, unit_run…) and of its workers shares the page's
// network governor: a bounded number in flight and per second, slowed down when the host
// stops answering, so the operator's address is never taken for a flood.
// The answer carries `ms`, the time of the network leg alone (the governor's wait for a turn is not
// the host's speed): the scan sizes its batches from it.
const api = createApi((url, init) => netGovernor.run(async () => {
  const t0 = Date.now();
  const r = await apiFetchStatus(url, init);
  if (r && typeof r === 'object') r.ms = Date.now() - t0;
  return r;
}));
netGovernor.onChange = () => schedulePaint();
// The other admin tabs of this browser: one request quota, one tab per dataset (SPEC §7.3).
// Another tab took or left a dataset: its buttons and the counts change, so the whole view is redrawn.
let _tabsPaint = null;
const tabs = new TabCoordinator({
  governor: netGovernor,
  onChange: () => { if (!_tabsPaint) _tabsPaint = setTimeout(() => { _tabsPaint = null; paint(); }, 250); },
});
if (typeof window !== 'undefined') window.addEventListener('pagehide', (e) => { if (!e.persisted) tabs.close(); });

/** Another tab of this browser converts `id` (and this one does not). */
function elsewhere(id) { return !laneOf(id) && tabs.heldElsewhere(id); }

let _status = null;
let _loading = false;
let _loadError = null;
// The visible scan (scanAll): the one running, or the last one that finished (its summary stays).
let _scan = null;
let _scanSeq = 0;
let _reloadAfterScan = false;
const _lanes = { browser: null, server: null };   // Runner per executor
const _progress = new Map();                       // dataset id → last progress event
// Sources (the shared pool, each lane's API calls) currently waiting for the link.
const _offline = new Set();
let _pool = null;
let _dsExec = null;
const _browserCaps = {};                           // migration → { available, reasons } | { pending: true }
let _speed = { running: false, elapsed: 0, live: null, result: null };
let _paintTimer = null;
let _guardsBound = false;

// ── Formatting ────────────────────────────────────────────────────────────────

function fmtMB(bytes) {
  const mb = (bytes || 0) / (1024 * 1024);
  return `${fmtNum(mb, mb >= 100 ? 0 : 1)} ${t('dupd.unitMB', 'MB')}`;
}

/** "12.5 % · 40 / 320 units · 96 without data, already done" — the counts of workProgress. */
function workStats(p) {
  const w = workProgress(p);
  const empty = w.empty ? ` · ${escHtml(t('dupd.emptyDone', '{n} without data, already done', { n: w.empty }))}` : '';
  return { pct: w.pct, html: `<b>${fmtNum(w.pct, 1)} %</b> · ${w.done} / ${w.total} ${escHtml(t('dupd.units', 'units'))}${empty}` };
}

function fmtDuration(sec) {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return '—';
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return t('dupd.durHM', '{h} h {m} min', { h, m });
  if (m) return t('dupd.durMS', '{m} min {s} s', { m, s });
  return t('dupd.durS', '{s} s', { s });
}

function lang() {
  try { return (I18n && I18n.getLanguage && I18n.getLanguage()) || 'en'; } catch (_) { return 'en'; }
}

function fmtNum(n, digits = 1) {
  try { return Number(n).toLocaleString(lang(), { maximumFractionDigits: digits, minimumFractionDigits: digits }); } catch (_) { return Number(n).toFixed(digits); }
}

function loc(v) {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return v[lang()] || v.en || Object.values(v)[0] || '';
}

function typeLabel(type) {
  try { return Utils && Utils.datasetTypeLabel ? Utils.datasetTypeLabel(type) : type; } catch (_) { return type; }
}

function registry() { return (_status && _status.migrations) || []; }
function datasets() { return (_status && _status.datasets) || []; }
function migration(id) { return registry().find((m) => m.id === id) || null; }
function migTitle(id) { return loc(migration(id) && migration(id).title) || id; }
function dsById(id) { return datasets().find((d) => d.id === id) || null; }
function chainOf(ds) { return migrationChain(ds, registry()); }
function needsWork(ds) { return chainOf(ds).length > 0; }
function dsName(ds) { return (ds && (ds.name || ds.folder || ds.id)) || ''; }
function nameOf(id) { return dsName(dsById(id)) || id; }
function other(x) { return x === 'browser' ? 'server' : 'browser'; }

const REASONS = {
  no_webp_decode: () => t('dupd.reasonWebp', 'the server cannot decode lossless WebP images'),
  no_webp_encode: () => t('dupd.reasonWebpEncodeServer', 'the server cannot encode lossless WebP images'),
  no_numpy: () => t('dupd.reasonNumpy', 'the server has no NumPy'),
  no_compression_stream: () => t('dupd.reasonCompression', 'this browser has no compression streams'),
  no_png_codec: () => t('dupd.reasonPng', 'this browser does not round-trip PNG tiles exactly'),
  no_plane_codec: () => t('dupd.reasonPng', 'this browser does not round-trip PNG tiles exactly'),
  no_handler: () => t('dupd.reasonHandler', 'this page has no converter for this update'),
  no_zlib: () => t('dupd.reasonZlib', 'the server has no zlib compression'),
  low_memory: () => t('dupd.reasonMemory', 'the server allows less than 128 MiB of memory per request'),
  exec_time_too_short: () => t('dupd.reasonTime', 'the server stops requests after less than 10 seconds'),
  no_webp_lossy_encode: () => t('dupd.reasonWebpLossy', 'this browser cannot encode lossy WebP images'),
  browser_only: () => t('dupd.reasonBrowserOnly', 'on this server, this update runs in the browser'),
};
// Codes both executors may report, worded for the one that reported them.
const EXEC_REASONS = {
  no_webp_lossless_encode: {
    browser: () => t('dupd.reasonWebpEncode', 'this browser cannot encode lossless WebP images'),
    server: () => t('dupd.reasonWebpEncodeServer', 'the server cannot encode lossless WebP images'),
  },
};
function reasonText(code, executor) {
  const per = EXEC_REASONS[code];
  if (per) return (per[executor] || per.browser)();
  return (REASONS[code] || (() => code))();
}

const ERRORS = {
  // What stopped a background run (api/_migrations_bg.php lumen_mig_bg_classify); PHP's own words go to the console.
  out_of_memory: () => t('dupd.errOutOfMemory', 'the server ran out of memory (on PHP: its memory_limit)'),
  time_limit: () => t('dupd.errTimeLimit', 'the server stopped the request at its time limit (on PHP: max_execution_time)'),
  internal_error: () => t('dupd.errInternal', 'an unexpected error on the server'),
  killed: () => t('dupd.errKilled', 'the host ended the server process without a word (a limit of the hosting: memory, time)'),
  source_changed: () => t('dupd.errSourceChanged', 'the dataset was re-processed since the update started'),
  brick_undecodable: () => t('dupd.errBrick', 'a brick could not be decoded'),
  incomplete: () => t('dupd.errIncomplete', 'some units are not done yet'),
  no_progress: () => t('dupd.errNoProgress', 'the server made no progress'),
  request_failed: () => t('dupd.errRequest', 'a request keeps failing'),
  prepare_failed: () => t('dupd.errPrepare', 'the dataset could not be read'),
  unauthorized: () => t('dupd.reasonAuth', 'session expired'),
  unit_blocked: () => t('dupd.errBlocked', 'a lower level of the pyramid is not complete yet'),
  bad_webp: () => t('dupd.errBadWebp', 'the server refused a converted brick'),
  bad_blob: () => t('dupd.errBadBlob', 'the server refused a converted unit'),
  insufficient_disk: () => t('dupd.errDisk', 'not enough disk space on the server (needed / free)'),
  no_executor: () => t('dupd.errNoExecutor', 'neither this browser nor the server can run this update'),
  unit_timeout: () => t('dupd.errUnitTimeout', 'the server cannot convert one unit within its time limit'),
  speedtest_sample_missing: () => t('dupd.errSample', 'the test block is missing from this installation'),
  body_truncated: () => bodyLimitText(),
  body_too_large: () => bodyLimitText(),
  lock_unavailable: () => t('dupd.errLockUnavailable', 'the server cannot lock this update\'s journal file (check the permissions of uploads/migrations)'),
  unit_over_memory: () => t('dupd.errUnitOverMemory', 'a converted unit needs more memory than the server allows; raise memory_limit in the PHP settings'),
};
/** Codes whose server detail is an internal name (a lock file): never shown. */
const NO_DETAIL = new Set(['lock_unavailable', 'unit_over_memory', 'out_of_memory', 'time_limit', 'internal_error', 'killed']);
/**
 * The server's own words for a failed background run or entry (an exception text, PHP's
 * message) go to the console, never the page — once each, not at every redraw of the tab.
 */
function logBgFailures(bg) {
  const items = [];
  const err = bg && bg.lastRun && bg.lastRun.error;
  if (err && err.detail) items.push([`run|${bg.lastRun.ended || ''}|${err.code}|${err.dataset || ''}`, 'the last background run stopped:', err.code, err.dataset || '', err.detail]);
  for (const e of (bg && bg.queue) || []) {
    if (e.state === 'failed' && e.detail) items.push([`entry|${e.dataset}|${e.finishedAt || ''}|${e.error}`, 'background conversion of', e.dataset, 'stopped:', e.error, e.detail]);
  }
  for (const [key, ...words] of items) {
    if (_bgLogged.has(key)) continue;
    _bgLogged.add(key);
    console.error('Data updates:', ...words);
  }
}
/** A request body over the host's limit: on PHP that limit is post_max_size (status.server.maxUnitBody). */
function bodyLimitText() {
  const limit = Number(_status && _status.server && _status.server.maxUnitBody) || 0;
  return t('dupd.errBodyTooLarge', 'a converted unit is larger than the server accepts in one request ({limit}); raise post_max_size in the PHP settings',
    { limit: limit ? fmtMB(limit) : '?' });
}
/** A server/worker error code in words, with its detail when there is one. */
function errorText(code, detail) {
  const base = code ? (ERRORS[code] ? ERRORS[code]() : code) : '';
  if (detail && detail !== base && !NO_DETAIL.has(code)) return base ? `${base} (${detail})` : String(detail);
  return base || t('dupd.errUnknown', 'unknown error');
}
/**
 * What is wrong with a dataset the server could not read or that is inconsistent (`row.problem`), in
 * words. The detail (an exception text, a server path) never reaches the page: it goes to the console
 * where the row arrives. Only the file-level details of a damaged brick tree are shown, as before.
 */
const PROBLEMS = {
  no_manifest: () => t('dupd.errNoManifest', 'the dataset has no brick manifest'),
  manifest_invalid: () => t('dupd.errManifestInvalid', 'the brick manifest of the dataset is not valid'),
  bricks_v3_invalid: () => t('dupd.errBricksInvalid', 'the brick files of the dataset are inconsistent'),
  bricks_v5_invalid: () => t('dupd.errBricksInvalid', 'the brick files of the dataset are inconsistent'),
  status_failed: () => t('dupd.errStatusFailed', 'this dataset could not be read'),
  bad_dataset: () => t('dupd.errBadDataset', 'the folder of this dataset leads outside the data folder'),
};
const PROBLEM_DETAIL = new Set(['manifest_invalid', 'bricks_v3_invalid', 'bricks_v5_invalid']);
function problemText(code, detail) {
  const base = PROBLEMS[code] ? PROBLEMS[code]() : t('dupd.errProblem', 'this dataset has a problem (the browser console has the details)');
  return detail && PROBLEM_DETAIL.has(code) ? `${base} (${detail})` : base;
}
/**
 * A failure the browser met (a job, a retry, the speed test) in words. Its exception text
 * ("Failed to fetch", a worker's message) is English and technical: it goes to the console
 * where it happens, and only a code this tab knows is put into words.
 */
function failureText(code, detail) {
  if (code && ERRORS[code]) return errorText(code, detail);
  return t('dupd.errUnexpected', 'an unexpected error occurred (details in the browser console)');
}
/** A history row's failure; an automatic restart keeps its cause in errCode. */
function logFailureText(e) {
  return failureText(e.code === 'auto_retry' ? e.errCode : e.code, e.detail);
}

function execName(x) {
  return x === 'server' ? t('dupd.execServer', 'The server') : t('dupd.execBrowser', 'This browser');
}
function execIcon(x) { return x === 'server' ? 'server' : 'monitor'; }

// ── Per-viewer conveniences (localStorage) ────────────────────────────────────

function readJson(key, fallback) {
  try { const v = JSON.parse(storageGet(key) || 'null'); return v === null ? fallback : v; } catch (_) { return fallback; }
}

function keepPreviousOn() { return storageGet(KEEP_PREV_KEY) === '1'; }

const _foldOpen = new Map();   // fold key -> open, kept across full repaints
// What each fold was last drawn as: a `toggle` that only confirms it (the browser fires one when a
// fold is inserted already open) is not the operator's choice and must not be remembered as one.
const _foldRendered = new Map();
function foldOpen(key, dflt) {
  const open = !!(_foldOpen.has(key) ? _foldOpen.get(key) : dflt);
  _foldRendered.set(key, open);
  return open ? ' open' : '';
}

function readLog() { const v = readJson(LOG_KEY, []); return Array.isArray(v) ? v : []; }
function pushLog(entry) {
  storageSet(LOG_KEY, JSON.stringify([{ at: new Date().toISOString(), ...entry }, ...readLog()].slice(0, LOG_MAX)));
}

function dsExec() {
  if (_dsExec) return _dsExec;
  const v = readJson(DS_EXEC_KEY, {});
  _dsExec = {};
  if (v && typeof v === 'object') for (const k of Object.keys(v)) if (EXECS.includes(v[k])) _dsExec[k] = v[k];
  return _dsExec;
}
function setDsExec(id, x) { dsExec()[id] = x; storageSet(DS_EXEC_KEY, JSON.stringify(dsExec())); }

function speedResult() {
  if (_speed.result === null) {
    const v = readJson(SPEED_KEY, null);
    _speed.result = v && v.browser && v.server ? v : false;
  }
  return _speed.result || null;
}

// ── Executors ─────────────────────────────────────────────────────────────────

/** Can executor `x` run migration `mid`? The browser counts as able until its probe answers. */
function stepOk(x, mid) {
  if (x === 'server') return serverCapability(_status && _status.server, mid).available;
  const b = _browserCaps[mid];
  return !(b && b.available === false);
}

/** Why `x` cannot run `mid`, in words. */
function stepWhyNot(x, mid) {
  const cap = x === 'server' ? serverCapability(_status && _status.server, mid) : _browserCaps[mid];
  const codes = (cap && cap.reasons) || [];
  return codes.map((c) => reasonText(c, x)).join('; ') || t('dupd.reasonUnknown', 'capability check unavailable');
}

/** The executor that runs step `mid` of a dataset given to `x`: x itself, else the other one. */
function stepExec(x, mid) {
  if (stepOk(x, mid)) return x;
  return stepOk(other(x), mid) ? other(x) : null;
}

function canUse(x, ds) { return chainOf(ds).some((mid) => stepOk(x, mid)); }

/** The speed test's winner, if a test was run. */
function recommended() {
  const r = speedResult();
  return r && r.scores ? r.scores.winner : null;
}

/** The lane holding `id` (current or queued), or null. */
function laneOf(id) {
  for (const x of EXECS) {
    const r = _lanes[x];
    if (r && ((r.current && r.current.dataset === id) || r.queue.some((q) => q.dataset === id))) return x;
  }
  return null;
}

/** The executor of a dataset: its lane while it runs, else the operator's pick, else the default. */
/**
 * m005 / m006 on a PHP server: one request at a time, in PHP arithmetic, where the browser
 * runs a pool of workers in native code. The speed test converts an m002 block and does not
 * see that gap, so for these steps the browser stays the default; the server is the
 * operator's choice (the per-dataset switch).
 */
function serverSlowFor(ds) {
  const s = _status && _status.server;
  return !!(s && s.backend === 'php') && chainOf(ds).some((mid) => mid === 'm005-matrix' || mid === 'm006-q30');
}

function execOf(ds) {
  const lane = laneOf(ds.id);
  if (lane) return lane;
  const pick = dsExec()[ds.id];
  if (pick && canUse(pick, ds)) return pick;
  const order = serverSlowFor(ds) ? ['browser', 'server'] : [recommended(), 'browser', 'server'];
  for (const x of order) if (x && canUse(x, ds)) return x;
  return null;
}

// ── Background (api/_migrations_bg.php ↔ dataset_migrations.background_*) ─────
//
// A dataset sent to the background is converted on the server by a scheduled task (a cron on a
// PHP host, a thread on the Python server), page open or not. Whether such a task comes by is
// known only from its heartbeat: `background.active`. Otherwise the box says how to set one up,
// and that this page must stay open meanwhile.

let _bgLink = null;      // the secret address just made: shown once, never stored
const _bgLogged = new Set(); // failures of background runs already written to the console (once each)
let _bgTimer = null;     // silent refresh while queued datasets convert in the background
const BG_REFRESH_MS = 30000;

function bgView() { return (_status && _status.background) || { supported: false }; }
function bgEntry(id) { return (bgView().queue || []).find((e) => e.dataset === id) || null; }
/** Queued or converting in the background: the page does not drive it. */
function bgBusy(id) { const e = bgEntry(id); return !!(e && (e.state === 'queued' || e.state === 'running')); }
/** Every step of its chain can run on the server, and the server has a background runner. */
function canBackground(ds) {
  const chain = chainOf(ds);
  return !!bgView().supported && chain.length > 0 && chain.every((mid) => stepOk('server', mid));
}

// ── Lanes ─────────────────────────────────────────────────────────────────────

function absUrl(rel) { return new URL(rel, document.baseURI).href; }

function datasetBase(id) {
  const ds = dsById(id);
  const type = ds ? ds.type : String(id).split('/')[0];
  const folder = ds ? ds.folder : String(id).split('/').slice(1).join('/');
  return absUrl(`DATA_WEB/${encodeURIComponent(type)}/${encodeURIComponent(folder)}/`);
}

function poolOptions(extra) {
  const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
  // navigator.deviceMemory is capped at 8 (GB) by the browsers that give it: below 8, two.
  const mem = (typeof navigator !== 'undefined' && Number(navigator.deviceMemory)) || 8;
  return {
    // Each unit holds ≈ 16 MiB of planes plus its compressed bricks and tiles (an m005 batch
    // up to 48 MiB of inputs): up to four workers on a machine with the cores and memory, every
    // request still through the page's governor.
    workers: Math.max(1, Math.min(mem >= 8 ? 4 : 2, Math.floor(cores / 2))),
    slots: 2,
    endpoint: absUrl(API_MIGRATIONS),
    csrf: () => getCsrf(),
    spawn: () => new Worker(absUrl(`js/workers/migration-worker.js${V}`)),
    governor: netGovernor,
    // What one request body may carry on this host (a PHP host's post_max_size).
    maxBody: () => Number(_status && _status.server && _status.server.maxUnitBody) || 0,
    onNet: (online) => setOnline('pool', online),
    ...(extra || {}),
  };
}

function setOnline(source, online) {
  const was = _offline.size === 0;
  if (online) _offline.delete(source); else _offline.add(source);
  if ((_offline.size === 0) !== was) schedulePaint();
}
function isOnline() { return _offline.size === 0; }

/** The browser executor's pool, shared by both lanes (a server-lane step the server cannot run lands here too). */
function sharedPool() {
  if (!_pool || _pool.dead) _pool = new WorkerPool(poolOptions());
  return _pool;
}

function lane(x) {
  if (!_lanes[x]) {
    _lanes[x] = new Runner({
      api,
      pool: sharedPool,
      datasetBase,
      onEvent: (e) => onLaneEvent(x, e),
      executorFor: (mid) => stepExec(x, mid),
      claim: (id) => tabs.claim(id),
      // Read when the step finalizes: the box applies to every 3 → 4 update finishing from then on.
      keepPrevious: (_ds, mid) => (mid === 'm004-bricks-v3' || mid === 'm005-matrix') && keepPreviousOn(),
    });
  }
  return _lanes[x];
}

function laneState(x) { return _lanes[x] ? _lanes[x].state : 'idle'; }
function isRunning() { return EXECS.some((x) => ['running', 'pausing'].includes(laneState(x))); }
function isPaused() { return EXECS.some((x) => laneState(x) === 'paused' && _lanes[x].queue.length); }
function anyActive() { return isRunning() || isPaused(); }

/** Runs each relevant handler's probe once, in a one-worker pool dropped afterwards. */
function probeBrowser() {
  const todo = registry().filter((m) => !_browserCaps[m.id]);
  if (!todo.length) return;
  const pool = new WorkerPool(poolOptions({ workers: 1, onNet: (online) => setOnline('probe', online) }));
  const runs = todo.map((m) => {
    _browserCaps[m.id] = { pending: true };
    let p;
    try { p = pool.probe(m.id); } catch (err) { p = Promise.reject(err); }
    return p.then((c) => { _browserCaps[m.id] = c; })
      .catch(() => { _browserCaps[m.id] = { available: false, reasons: ['no_handler'] }; });
  });
  Promise.allSettled(runs).then(() => { pool.terminate(); paint(); });
}

function onLaneEvent(x, e) {
  if (e.type === 'progress') { _progress.set(e.dataset, e); schedulePaint(); return; }
  if (e.type === 'net') { setOnline(`lane:${x}`, !!e.online); return; }
  if (e.type === 'elsewhere') {
    toast(t('dupd.toastElsewhere', '{name} is already being updated in another tab of this browser.', { name: nameOf(e.dataset) }), 'info');
    schedulePaint();
    return;
  }
  if (e.type === 'log' && e.code === 'auto_retry') {
    console.error('Data update of', e.dataset, 'failed, restarting:', e.errCode || '', e.error);
    pushLog({ ok: false, retrying: true, dataset: e.dataset, name: nameOf(e.dataset), migration: e.migration, error: e.error, code: e.code, errCode: e.errCode || null, detail: e.detail || null, attempt: e.attempt });
    toast(t('dupd.toastAutoRetry', '{name}: {error} — restarting by itself in {s} s (attempt {n})', { name: nameOf(e.dataset), error: failureText(e.errCode, e.detail), s: Math.round(e.delayMs / 1000), n: e.attempt }), 'warning');
    return;
  }
  if (e.type === 'job_done') {
    pushLog({ ok: true, dataset: e.dataset, name: nameOf(e.dataset), migration: e.migration, executor: e.executor, seconds: e.seconds, units: e.units, formatVersion: e.formatVersion });
    _progress.delete(e.dataset);
    // One toast per dataset, when its last step lands (the lane still holds the step just done).
    const r = _lanes[x];
    const more = r && r.queue.some((q) => q.dataset === e.dataset && q.migration !== e.migration);
    if (!more) toast(t('dupd.toastDone', '{name} updated to format {v}', { name: nameOf(e.dataset), v: e.formatVersion }), 'success');
    load();
    return;
  }
  if (e.type === 'job_failed') {
    console.error('Data update of', e.dataset, 'failed:', e.code || '', e.error, e.detail || '');
    pushLog({ ok: false, dataset: e.dataset, name: nameOf(e.dataset), migration: e.migration, error: e.error, code: e.code, detail: e.detail });
    _progress.delete(e.dataset);
    if (e.code === 'unit_timeout' && x === 'server') { onUnitTimeout(e); return; }
    toast(t('dupd.toastFailed', 'Update of {name} failed: {error}', { name: nameOf(e.dataset), error: failureText(e.code, e.detail) }), 'error');
    load();
    return;
  }
  if (e.type === 'state') {
    tabs.setActive(isRunning());
    if (e.state === 'paused' && e.reason === 'unauthorized') {
      toast(t('dupd.toastSession', 'Session expired — sign in again, then resume.'), 'warning');
      // A 401 seen by a worker never reaches the shell's handler: this status read does,
      // and brings up the sign-in card.
      load();
    }
    if (e.state === 'idle') load();
    paint();
  }
}

// Datasets already moved to the browser after a unit_timeout: once only, so a browser that
// fails too ends in the history instead of a loop.
const _timeoutSwitched = new Set();

/**
 * The server could not convert a unit in time, twice (unit_timeout). The journal is shared by
 * both executors: when this browser can run the migration, the dataset continues in the
 * browser lane; otherwise the operator is told why.
 */
function onUnitTimeout(e) {
  const browserOk = stepOk('browser', e.migration);
  if (!browserOk || _timeoutSwitched.has(e.dataset)) {
    toast(t('dupd.toastUnitTimeoutStuck', 'Update of {name} stopped: {error}. {hint}', {
      name: nameOf(e.dataset), error: errorText('unit_timeout'),
      hint: browserOk ? t('dupd.unitTimeoutRetry', 'Retry it in this browser, or reprocess the dataset with the pipeline.')
        : t('dupd.unitTimeoutNoBrowser', 'This browser cannot run this update either; reprocess the dataset with the pipeline.') }), 'error');
    load();
    return;
  }
  _timeoutSwitched.add(e.dataset);
  setDsExec(e.dataset, 'browser');
  toast(t('dupd.toastUnitTimeoutSwitch', '{update}: the server cannot convert some units in time. Continuing {name} in this browser.', {
    update: migTitle(e.migration), name: nameOf(e.dataset) }), 'warning');
  // The browser picks the job up where the server stopped, once the status says where that is.
  freshLoad().then(() => updateDatasets([e.dataset])).catch(() => {});
}

/** A status read that starts after any one in flight (load() skips while one runs). */
async function freshLoad() {
  while (_loading) await new Promise((res) => setTimeout(res, 100));
  await load();
}

function updateDatasets(ids) {
  // "Update all" waits for the scan: the list is not complete before it ends. A row already read can go.
  if (!_status || (!ids && (isScanning() || scanIncomplete()))) return;
  const list = (ids ? ids.map(dsById).filter(Boolean) : datasets()).filter((ds) => needsWork(ds) && !laneOf(ds.id) && !elsewhere(ds.id) && !bgBusy(ds.id));
  if (!list.length) { if (!ids) toast(t('dupd.nothing', 'Everything is up to date.'), 'info'); return; }
  const stuck = new Set();
  for (const ds of list) {
    const x = execOf(ds);
    if (!x) { stuck.add(dsName(ds)); continue; }
    if (chainOf(ds).some((mid) => !stepExec(x, mid))) stuck.add(dsName(ds));
    setDsExec(ds.id, x);
    const r = lane(x);
    r.enqueue(buildQueue([ds], registry(), [ds.id]));
    if (r.state === 'paused') r.resume();
  }
  if (stuck.size) {
    toast(t('dupd.toastNoExecutor', 'Neither executor can run every step of: {list}. Those steps will fail.', { list: [...stuck].join(', ') }), 'warning');
  }
  bindGuards();
  paint();
}

async function retryDataset(id) {
  const ds = dsById(id);
  if (ds && ds.job && ds.job.state === 'failed') {
    // A failed journal (source changed, assembly error) is not resumable: start afresh.
    const r = await api.cancel(id, ds.job.migration);
    if (!r.ok) { toast(t('dupd.cancelFailed', 'Could not discard the job.'), 'error'); return; }
    await load();
  }
  updateDatasets([id]);
}

async function cancelDataset(id) {
  const ds = dsById(id);
  if (!confirm(t('dupd.confirmCancel', 'Discard the progress of this update? The dataset stays as it was.'))) return;
  const x = laneOf(id);
  const r = x && _lanes[x];
  if (r && r.current && r.current.dataset === id) {
    const wasRunning = r.state === 'running';
    const res = await r.cancelCurrent();
    if (res && !res.ok) toast(t('dupd.cancelFailed', 'Could not discard the job.'), 'error');
    // The rest of that lane's queue was not cancelled: it carries on.
    if (wasRunning && r.queue.length) r.resume();
  } else {
    if (r) r.queue = r.queue.filter((q) => q.dataset !== id);
    if (ds && ds.job) {
      const res = await api.cancel(id, ds.job.migration);
      if (!res.ok) toast(t('dupd.cancelFailed', 'Could not discard the job.'), 'error');
    }
  }
  _progress.delete(id);
  await load();
}

function pauseAll() { for (const x of EXECS) if (laneState(x) === 'running') _lanes[x].pause(); paint(); }
function resumeAll() { for (const x of EXECS) { const r = _lanes[x]; if (r && r.queue.length && (r.state === 'paused' || r.state === 'failed')) r.resume(); } paint(); }

// ── Speed test ────────────────────────────────────────────────────────────────

async function runSpeed() {
  if (_speed.running || anyActive() || isScanning() || !_status) return;
  const serverCap = serverCapability(_status.server, SPEEDTEST_SERVER_MIGRATION);
  _speed = { running: true, elapsed: 0, live: null, result: speedResult() || false };
  paint();
  const pool = new WorkerPool(poolOptions({ onNet: (online) => setOnline('speedtest', online) }));
  let res;
  try {
    res = await runSpeedtest({
      pool, api, seconds: SPEEDTEST_SECONDS, server: serverCap.available,
      onTick: (s) => { _speed.elapsed = s.elapsed; _speed.live = s; paintSpeed(); },
    });
  } catch (err) {
    res = null;
    console.error('Speed test failed:', err);
    toast(t('dupd.speedFailed', 'The speed test could not run: {error}', { error: failureText(err && err.code, null) }), 'error');
  } finally {
    pool.terminate();
  }
  if (res) {
    if (!serverCap.available) { res.server.code = 'server_unavailable'; res.server.detail = (serverCap.reasons || []).join(','); }
    for (const x of ['browser', 'server']) {
      const s = res[x];
      if (s && s.error && s.error !== 'skipped' && s.code !== 'server_unavailable') console.error('Speed test,', x, 'side:', s.code || '', s.error);
    }
    const side = (s) => ({ blocks: s.blocks, seconds: s.seconds, bytesIn: s.bytesIn, bytesOut: s.bytesOut, error: s.error, code: s.code, detail: s.detail });
    _speed.result = { at: new Date().toISOString(), seconds: res.seconds, browser: side(res.browser), server: side(res.server), scores: speedtestScores(res) };
    storageSet(SPEED_KEY, JSON.stringify(_speed.result));
  }
  _speed.running = false;
  _speed.live = null;
  paint();
}

/** Why a side of the speed test has no score, in words. */
function speedSideError(x, s) {
  if (!s || !s.error) return '';
  if (s.code === 'server_unavailable') {
    const codes = String(s.detail || '').split(',').filter(Boolean);
    return codes.length ? codes.map((c) => reasonText(c, 'server')).join('; ') : t('dupd.serverOff', 'the server cannot convert data itself');
  }
  if (s.code && (REASONS[s.code] || EXEC_REASONS[s.code])) return reasonText(s.code, x);
  return failureText(s.code, null);
}

// ── Guards: leaving the tab or the page pauses every lane ─────────────────────

function bindGuards() {
  if (_guardsBound) return;
  _guardsBound = true;
  window.addEventListener('beforeunload', (e) => {
    if (!isRunning()) return;
    // The browser shows its own prompt; the jobs pause either way (the journal keeps them).
    for (const x of EXECS) if (_lanes[x]) _lanes[x].pauseNow('unload');
    e.preventDefault();
    e.returnValue = '';
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.adm-nav-item[data-tab]');
    if (!b || b.dataset.tab === TAB_ID || !isRunning()) return;
    if (!document.querySelector(`.adm-tabpanel.active[data-tab="${TAB_ID}"]`)) return;
    if (!confirm(t('dupd.leaveConfirm', 'An update is running. Leaving this tab pauses it (you can resume later). Leave?'))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    for (const x of EXECS) if (laneState(x) === 'running') _lanes[x].pause('left_tab');
  }, true);
}

// ── Rendering ─────────────────────────────────────────────────────────────────

function schedulePaint() {
  if (_paintTimer) return;
  // A timer, not requestAnimationFrame: a hidden tab must still record progress.
  _paintTimer = setTimeout(() => { _paintTimer = null; paintLive(); }, 200);
}

function root() { return el('dataset-updates-root'); }

function bar(pct, cls = '') {
  const p = Math.max(0, Math.min(100, pct || 0));
  return `<div class="dupd-bar ${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.toFixed(0)}"><span style="width:${p.toFixed(2)}%"></span></div>`;
}

function speedCard() {
  const r = speedResult();
  const live = _speed.running ? _speed.live : null;
  const sides = {};
  for (const x of EXECS) {
    const s = live ? live[x] : r ? r[x] : null;
    // Live: the count so far; done: the measured throughput (speedtestScores).
    const score = !s || s.error ? null
      : live ? Math.round((10 * s.blocks) / SPEEDTEST_SECONDS)
        : r && r.scores && r.scores[x] !== null && r.scores[x] !== undefined ? r.scores[x] : Math.round((10 * s.blocks) / SPEEDTEST_SECONDS);
    sides[x] = { s, score };
  }
  // The server side cannot even start without WebP decode + zlib: say why instead of 0.
  const serverCap = serverCapability(_status && _status.server, SPEEDTEST_SERVER_MIGRATION);
  if (!serverCap.available) sides.server = { s: { blocks: 0, error: 'server_unavailable', code: 'server_unavailable', detail: (serverCap.reasons || []).join(',') }, score: null };
  const top = Math.max(1, ...EXECS.map((x) => sides[x].score || 0));
  const winner = !_speed.running && r && r.scores ? r.scores.winner : null;
  const rows = EXECS.map((x) => {
    const { s, score } = sides[x];
    const err = s && s.error && s.error !== 'skipped' && !(live && s.running) ? speedSideError(x, s) : '';
    const off = !!err;
    const sub = err
      ? err
      : s ? t('dupd.speedBlocks', '{n} blocks in {s} s', { n: s.blocks, s: fmtNum(live || !(s.seconds > 0) ? SPEEDTEST_SECONDS : s.seconds, 1) })
        : t('dupd.speedNotRun', 'not tested yet');
    const pct = score !== null ? (100 * score) / top : 0;
    const win = winner === x;
    return `<div class="dupd-race ${win ? 'is-win' : ''} ${off ? 'is-off' : ''} ${live && s && s.running ? 'is-live' : ''}">
      <div class="dupd-race-who"><i data-lucide="${execIcon(x)}"></i><div><b>${escHtml(execName(x))}</b><span>${escHtml(sub)}</span></div></div>
      <div class="dupd-race-track">${bar(pct, win ? 'is-win' : '')}</div>
      <div class="dupd-race-score"><b>${score !== null ? score : '—'}</b><span>${escHtml(t('dupd.speedPoints', 'points'))}</span></div>
      ${win ? `<span class="dupd-race-badge">${escHtml(t('dupd.speedFastest', 'Fastest'))}</span>` : ''}
    </div>`;
  }).join('');
  let verdict = '';
  if (_speed.running) {
    verdict = `<div class="dupd-race-clock">${bar((100 * _speed.elapsed) / SPEEDTEST_SECONDS, 'is-thin')}<span>${escHtml(fmtNum(_speed.elapsed, 1))} / ${SPEEDTEST_SECONDS} s</span></div>`;
  } else if (r && r.scores) {
    const sc = r.scores;
    const when = new Date(r.at).toLocaleString(lang());
    const text = sc.winner
      ? (sc.ratio && sc.ratio >= 1.05
        ? t('dupd.speedVerdict', '{who} is {x}× faster: it is proposed by default for every dataset.', { who: execName(sc.winner), x: fmtNum(sc.ratio, 1) })
        : t('dupd.speedVerdictOnly', '{who} is proposed by default for every dataset.', { who: execName(sc.winner) }))
      : t('dupd.speedTie', 'Both executors are as fast: pick either.');
    verdict = `<p class="dupd-speed-verdict"><i data-lucide="sparkles"></i><span>${escHtml(text)}</span></p>
      <p class="adm-muted dupd-small">${escHtml(t('dupd.speedWhen', 'Tested on {when}.', { when }))}</p>`;
  }
  const blocked = anyActive() || isScanning();
  return `<div class="adm-card-head"><i data-lucide="gauge"></i><span>${escHtml(t('dupd.speedTitle', 'Speed test'))}</span>
      <button class="adm-btn ${r ? 'adm-btn-ghost' : 'adm-btn-accent'} adm-btn-sm dupd-head-btn" data-dupd="speed" ${_speed.running || blocked ? 'disabled' : ''}>
        ${_speed.running ? '<span class="spinner spinner-sm"></span>' : '<i data-lucide="play"></i>'}
        ${escHtml(_speed.running ? t('dupd.speedRunning', 'Testing…') : r ? t('dupd.speedAgain', 'Run again') : t('dupd.speedRun', 'Run the test ({s} s)', { s: SPEEDTEST_SECONDS }))}</button></div>
    <div class="adm-card-body">
      <p class="adm-muted dupd-small dupd-speed-intro">${escHtml(t('dupd.speedIntro', 'Both executors convert the same test block (a synthetic 64³ brick) for {s} seconds at the same time; the browser also downloads and uploads it, in batches, as it would in a real update. The higher score converts faster. No dataset is read or modified.', { s: SPEEDTEST_SECONDS }))}</p>
      <div class="dupd-races">${rows}</div>
      ${verdict}
      ${blocked && !_speed.running ? `<p class="adm-muted dupd-small">${escHtml(isScanning() && !anyActive() ? t('dupd.speedScanning', 'Available once the scan is done.') : t('dupd.speedBlocked', 'Available when no update is running.'))}</p>` : ''}
    </div>`;
}

function paintSpeed() {
  const card = el('dupd-speed');
  if (!card) return;
  card.innerHTML = speedCard();
  refreshIcons(card);
}

/** The executor switch of a dataset row. */
function execSwitch(ds, locked) {
  const cur = execOf(ds);
  const rec = recommended();
  return `<div class="dupd-seg" role="radiogroup" aria-label="${escHtml(t('dupd.executor', 'Executor'))}">${EXECS.map((x) => {
    const able = canUse(x, ds);
    const why = able ? '' : chainOf(ds).map((mid) => stepWhyNot(x, mid)).filter(Boolean).join('; ');
    const on = cur === x;
    return `<button type="button" role="radio" aria-checked="${on}" class="dupd-seg-btn ${on ? 'is-on' : ''}"
      data-dupd="exec" data-id="${escHtml(ds.id)}" data-exec="${x}" ${!able || locked ? 'disabled' : ''}
      title="${escHtml(why || execName(x))}"><i data-lucide="${execIcon(x)}"></i><span>${escHtml(execName(x))}</span>${rec === x ? `<em class="dupd-seg-rec" title="${escHtml(t('dupd.recommended', 'Fastest in the speed test'))}">★</em>` : ''}</button>`;
  }).join('')}</div>`;
}

/** The steps a dataset needs, each marked with the executor that would run it when it differs. */
function stepChips(ds) {
  const chain = chainOf(ds);
  const x = execOf(ds);
  const repair = ds.repair && !(ds.pending || []).length;
  return chain.map((mid, i) => {
    const sx = x ? stepExec(x, mid) : null;
    const note = !sx ? `<em class="is-bad">${escHtml(t('dupd.stepNone', 'no executor'))}</em>`
      : sx !== x ? `<em title="${escHtml(stepWhyNot(x, mid))}">${escHtml(t('dupd.stepOn', 'on {who}', { who: execName(sx).toLowerCase() }))}</em>` : '';
    return `<span class="dupd-chip">${chain.length > 1 ? `<b>${i + 1}</b>` : ''}${escHtml(migTitle(mid))}${note}</span>`;
  }).join('') + (repair ? `<span class="dupd-chip is-warn">${escHtml(t('dupd.repair', 'repair'))}</span>` : '');
}

function rowActions(ds) {
  if (elsewhere(ds.id)) return '';
  const id = escHtml(ds.id);
  if (bgBusy(ds.id)) {
    return `<button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="bg-remove" data-id="${id}"><i data-lucide="pause"></i> ${escHtml(t('dupd.bgRemove', 'Take out of the background'))}</button>`;
  }
  const active = laneOf(ds.id);
  const out = [];
  if (!active && canBackground(ds)) {
    const failed = bgEntry(ds.id) && bgEntry(ds.id).state === 'failed';
    out.push(`<button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="bg-add" data-id="${id}" title="${escHtml(t('dupd.bgAddTitle', 'Converted on the server by the scheduled task: this page may be closed.'))}"><i data-lucide="moon"></i> ${escHtml(failed ? t('dupd.bgRetry', 'Retry in the background') : t('dupd.bgAdd', 'In the background'))}</button>`);
  }
  if (!active) {
    const x = execOf(ds);
    if (ds.job && ds.job.state === 'failed') out.push(`<button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="retry" data-id="${escHtml(ds.id)}" ${x ? '' : 'disabled'}><i data-lucide="rotate-ccw"></i> ${escHtml(t('dupd.retry', 'Retry'))}</button>`);
    else if (ds.job) out.push(`<button class="adm-btn adm-btn-accent adm-btn-sm" data-dupd="update" data-id="${escHtml(ds.id)}" ${x ? '' : 'disabled'}><i data-lucide="play"></i> ${escHtml(t('dupd.resume', 'Resume'))}</button>`);
    else if (ds.repair && !(ds.pending || []).length) out.push(`<button class="adm-btn adm-btn-accent adm-btn-sm" data-dupd="update" data-id="${escHtml(ds.id)}" ${x ? '' : 'disabled'}><i data-lucide="wrench"></i> ${escHtml(t('dupd.repairBtn', 'Repair'))}</button>`);
    else out.push(`<button class="adm-btn adm-btn-accent adm-btn-sm" data-dupd="update" data-id="${escHtml(ds.id)}" ${x ? '' : 'disabled'}><i data-lucide="download"></i> ${escHtml(t('dupd.update', 'Update'))}</button>`);
  }
  if (ds.job || active) out.push(`<button class="adm-btn adm-btn-ghost adm-btn-sm dupd-icon-btn" data-dupd="cancel" data-id="${escHtml(ds.id)}" title="${escHtml(t('dupd.cancel', 'Cancel'))}" aria-label="${escHtml(t('dupd.cancel', 'Cancel'))}"><i data-lucide="x"></i></button>`);
  return out.join('');
}

function pauseReason(r) {
  return r.reason === 'left_tab' ? t('dupd.reasonLeft', 'you left the tab')
    : r.reason === 'unload' ? t('dupd.reasonUnload', 'the page was closing')
      : r.reason === 'unauthorized' ? t('dupd.reasonAuth', 'session expired')
        : r.reason === 'offline' ? t('dupd.reasonOffline', 'the server could not be reached') : '';
}

/** The live part of a dataset row: progress while it runs or waits, the job left otherwise. */
function rowLive(ds, log) {
  const bg = bgEntry(ds.id);
  if (bg && (bg.state === 'queued' || bg.state === 'running')) {
    const j = ds.job;
    const step = bg.step || (j && j.migration);
    const label = bg.state === 'running' ? t('dupd.bgRunning', 'Converting in the background') : t('dupd.bgQueued', 'Waiting for the background');
    const head = `<div class="dupd-live-line"><span class="dupd-state ${bg.state === 'running' ? 'is-run' : 'is-wait'}">${escHtml(label)}</span>${step ? `<span>${escHtml(migTitle(step))}</span>` : ''}
      <span class="dupd-exec-tag"><i data-lucide="moon"></i>${escHtml(t('dupd.bgTag', 'background'))}</span></div>`;
    if (!j || !j.total) return head;
    const ws = workStats(j);
    return `${head}${bar(ws.pct, bg.state === 'running' ? 'is-run' : '')}<div class="dupd-live-stats"><span>${ws.html}</span></div>`;
  }
  if (bg && bg.state === 'failed') {
    // The sentence from the code alone: the server's words are under Technical details, once.
    return `<div class="dupd-live-line"><span class="dupd-state is-bad">${escHtml(t('dupd.bgFailed', 'Background conversion stopped'))}</span><span>${escHtml(errorText(bg.error))}</span></div>${techDetails(bg.detail, `tech-row:${bg.dataset}|${bg.finishedAt || ''}`)}`;
  }
  const x = laneOf(ds.id);
  const r = x && _lanes[x];
  if (r) {
    const p = r.current && r.current.dataset === ds.id ? _progress.get(ds.id) : null;
    if (!p) {
      const label = r.state === 'running' ? t('dupd.stQueued', 'Waiting for its turn')
        : r.state === 'pausing' ? t('dupd.stPausing', 'Pausing…') : t('dupd.stPaused', 'Paused');
      return `<div class="dupd-live-line"><span class="dupd-state is-wait">${escHtml(label)}</span>
        <span class="adm-muted">${escHtml(t('dupd.stQueuedOn', 'next on {who}', { who: execName(x).toLowerCase() }))}</span></div>`;
    }
    const ws = workStats(p);
    const pct = ws.pct;
    const st = r.state === 'running' ? `<span class="dupd-state is-run">${escHtml(t('dupd.stRunning', 'Running'))}</span>`
      : r.state === 'pausing' ? `<span class="dupd-state is-wait">${escHtml(t('dupd.stPausing', 'Pausing…'))}</span>`
        : `<span class="dupd-state is-wait">${escHtml(t('dupd.stPaused', 'Paused'))}${pauseReason(r) ? ' · ' + escHtml(pauseReason(r)) : ''}</span>`;
    const step = p.steps > 1 ? `${escHtml(t('dupd.step', 'step {i} of {n}', { i: p.step, n: p.steps }))} · ` : '';
    const eta = p.phase === 'finalizing'
      ? (p.assembly && p.assembly.planes ? t('dupd.assembling', 'Assembling planes {x}/{y}', { x: p.assembly.written, y: p.assembly.planes }) : t('dupd.finalizing', 'assembling and publishing…'))
      : t('dupd.etaLeft', '{t} left', { t: fmtDuration(p.eta) });
    const rate = p.rate > 0 ? ` · ${escHtml(t('dupd.rateVal', '{n} units/min', { n: fmtNum(p.rate * 60, 1) }))}` : '';
    return `<div class="dupd-live-line">${st}<span>${step}${escHtml(migTitle(p.migration))}</span>
        <span class="dupd-exec-tag"><i data-lucide="${execIcon(p.executor)}"></i>${escHtml(execName(p.executor))}</span></div>
      ${bar(pct, r.state === 'running' ? 'is-run' : '')}
      <div class="dupd-live-stats"><span>${ws.html}</span>
        <span>${escHtml(eta)}${rate}</span></div>`;
  }
  if (elsewhere(ds.id)) {
    return `<div class="dupd-live-line"><span class="dupd-state is-run">${escHtml(t('dupd.stElsewhere', 'In another tab'))}</span>
      <span class="adm-muted">${escHtml(t('dupd.elsewhereHint', 'Another tab of this browser is updating this dataset; follow it there.'))}</span></div>`;
  }
  const j = ds.job;
  if (!j) return '';
  if (j.state === 'failed') {
    // The browser's own verdict (a crashed worker, a lost link) never reaches the server journal:
    // the history keeps it.
    const last = (log || readLog()).find((l) => l.dataset === ds.id && l.error && l.code !== 'auto_retry');
    const why = j.error ? errorText(j.error, j.detail) : (last ? logFailureText(last) : '');
    return `<div class="dupd-live-line"><span class="dupd-state is-bad">${escHtml(t('dupd.stFailed', 'Failed'))}</span><span>${escHtml(why)}</span></div>`;
  }
  const ws = workStats(j);
  const pct = ws.pct;
  const label = j.state === 'assembling' ? t('dupd.stAssembling', 'Assembling') : t('dupd.stPaused', 'Paused');
  return `<div class="dupd-live-line"><span class="dupd-state is-wait">${escHtml(label)}</span><span>${escHtml(migTitle(j.migration))}</span></div>
    ${bar(pct)}
    <div class="dupd-live-stats"><span>${ws.html}</span>
      <span class="adm-muted">${escHtml(t('dupd.resumeHint', 'Resume to continue where it stopped.'))}</span></div>`;
}

function datasetRow(ds) {
  const active = !!laneOf(ds.id);
  const latest = (_status && _status.latest) || '?';
  const est = ds.estimate;
  const size = !est ? ''
    : !ds.job ? ` · ${remainingUnits(ds)} ${escHtml(t('dupd.units', 'units'))} · ${fmtMB(est.bytes)}`
      : ` · ${fmtMB(est.bytesTotal || est.bytes)}${est.bytesTotal && est.bytes < est.bytesTotal
        ? ` ${escHtml(t('dupd.mbLeft', '({mb} left)', { mb: fmtMB(est.bytes) }))}` : ''}`;
  const arr = arrival(ds.id);
  return `<article class="dupd-ds ${active ? 'is-active' : ''}${arr.cls}"${arr.style}>
    <div class="dupd-ds-main">
      <div class="dupd-ds-id">
        <span class="dupd-ds-name">${escHtml(dsName(ds))}</span>
        <span class="dupd-ds-meta">${escHtml(typeLabel(ds.type))}${ds.trees > 1 ? ' · ' + escHtml(t('dupd.trees', '{n} timepoints', { n: ds.trees })) : ''}
          · ${escHtml(t('dupd.formatFromTo', 'format {a} → {b}', { a: ds.formatVersion || 1, b: latest }))}${size}</span>
      </div>
      <div class="dupd-ds-steps">${stepChips(ds)}</div>
      ${ds.problem ? `<p class="adm-warn dupd-small dupd-ds-problem"><i data-lucide="alert-triangle"></i>${escHtml(problemText(ds.problem, ds.problemDetail))}</p>` : ''}
    </div>
    <div class="dupd-ds-ctrl">
      ${execSwitch(ds, active || bgBusy(ds.id))}
      <div class="dupd-ds-actions">${rowActions(ds)}</div>
    </div>
    <div class="dupd-ds-live" data-dupd-live="${escHtml(ds.id)}">${rowLive(ds)}</div>
  </article>`;
}

function laneStrip() {
  if (!anyActive()) return isOnline() ? '' : `<p class="adm-warn dupd-small dupd-note"><i data-lucide="wifi-off"></i>${escHtml(t('dupd.offline', 'Connection lost — waiting for the network, nothing is lost.'))}</p>`;
  const pills = EXECS.map((x) => {
    const r = _lanes[x];
    const st = laneState(x);
    const queued = r ? new Set(r.queue.map((q) => q.dataset)).size : 0;
    const text = st === 'running' || st === 'pausing'
      ? (queued > 1 ? t('dupd.laneRunningN', 'converting · {n} waiting', { n: queued - 1 }) : t('dupd.laneRunning', 'converting'))
      : st === 'paused' && queued ? t('dupd.lanePaused', 'paused · {n} left', { n: queued }) + (pauseReason(r) ? ` (${pauseReason(r)})` : '')
        : t('dupd.laneIdle', 'idle');
    const cur = r && r.current && (st === 'running' || st === 'pausing') ? r.current : null;
    const what = cur ? ` <span class="adm-muted">· ${escHtml(nameOf(cur.dataset))} — ${escHtml(t('dupd.step', 'step {i} of {n}', { i: cur.step || 1, n: cur.steps || 1 }))}</span>` : '';
    return `<span class="dupd-lane is-${st === 'pausing' ? 'running' : st}"><i data-lucide="${execIcon(x)}"></i><b>${escHtml(execName(x))}</b><span>${escHtml(text)}</span>${what}</span>`;
  }).join('');
  const paced = netGovernor.holding
    ? `<p class="adm-muted dupd-small dupd-note"><i data-lucide="timer"></i>${escHtml(t('dupd.paced', 'The host is answering slowly: requests are paced down so that it does not block this address.'))}</p>`
    : '';
  const n = tabs.activeTabs();
  const shared = n > 1
    ? `<p class="adm-muted dupd-small dupd-note"><i data-lucide="layers"></i>${escHtml(t('dupd.sharedTabs', '{n} tabs of this browser are updating datasets: they share one request quota.', { n }))}</p>`
    : '';
  return `<div class="dupd-lanes">${pills}</div>${paced}${shared}
    ${isOnline() ? '' : `<p class="adm-warn dupd-small dupd-note"><i data-lucide="wifi-off"></i>${escHtml(t('dupd.offline', 'Connection lost — waiting for the network, nothing is lost.'))}</p>`}
    ${isRunning() ? `<p class="adm-muted dupd-small dupd-note"><i data-lucide="info"></i>${escHtml(t('dupd.keepOpen', 'Keep this tab open: closing it or leaving it pauses the updates.'))}</p>` : ''}`;
}

/**
 * The server's own words of a failure (an exception, PHP's message, where it happened), folded
 * under the sentence that says it in words. The operator may have no other way into the host
 * (no SFTP, no error log): this is what they copy to whoever maintains the platform.
 */
function techDetails(detail, key) {
  if (!detail) return '';
  const text = String(detail);
  // Keyed like every fold of the tab, so it stays open (and readable) through the repaints; a new
  // failure (another key: its time is in it) starts closed.
  return `<details class="dupd-tech" data-dupd-fold="${escHtml(key)}"${foldOpen(key, false)}><summary>${escHtml(t('dupd.techDetails', 'Technical details'))}</summary>
    <p class="adm-muted dupd-small">${escHtml(t('dupd.techHelp', 'What the server said. Copy it for whoever maintains the platform.'))}</p>
    <pre class="dupd-tech-text">${escHtml(text)}</pre>${copyButton(text)}</details>`;
}

function copyButton(value) {
  return `<button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="bg-copy" data-copy="${escHtml(value)}"><i data-lucide="copy"></i> ${escHtml(t('dupd.bgCopy', 'Copy'))}</button>`;
}

/** The secret address of the background runner for an online cron service. */
function bgLinkUrl(token) {
  return `${absUrl('api/migrations-cron.php')}?token=${encodeURIComponent(token)}`;
}

/**
 * Whether datasets can convert with this page closed, and how to make it so: the runner came by
 * recently (or this server has its own thread), or the setup — the host's cron, or an online
 * cron service calling the secret address — and, meanwhile, the page must stay open.
 */
function backgroundBox() {
  const bg = bgView();
  if (!bg.supported) return '';
  const queue = bg.queue || [];
  const waiting = queue.filter((e) => e.state === 'queued' || e.state === 'running').length;
  const ago = Number.isFinite(bg.lastRunAgo) ? fmtDuration(bg.lastRunAgo) : null;
  let head;
  if (bg.active) {
    const how = bg.runner === 'thread'
      ? t('dupd.bgOnThread', 'This server converts the datasets sent to the background itself, whether this page is open or not.')
      : t('dupd.bgOnCron', 'A scheduled task came by {ago} ago: the datasets sent to the background go on when this page is closed.', { ago: ago || '0 s' });
    head = `<p class="dupd-bg-title"><i data-lucide="moon"></i><b>${escHtml(t('dupd.bgOnTitle', 'Background conversion is on'))}</b></p>
      <p class="adm-muted dupd-small">${escHtml(how)}</p>`;
  } else {
    const why = ago
      ? t('dupd.bgOffStale', 'The last scheduled task came by {ago} ago. Until one comes again, keep this page open while a dataset converts.', { ago })
      : t('dupd.bgOffNever', 'No scheduled task has come by on this host. Until one does, keep this page open while a dataset converts.');
    head = `<p class="dupd-bg-title"><i data-lucide="moon"></i><b>${escHtml(t('dupd.bgOffTitle', 'No background conversion yet'))}</b></p>
      <p class="adm-muted dupd-small">${escHtml(why)}</p>
      ${waiting ? `<p class="adm-warn dupd-small">${escHtml(t('dupd.bgWaiting', '{n} dataset(s) wait for the next scheduled run.', { n: waiting }))}</p>` : ''}`;
  }
  // The last run died (an exception, PHP out of memory or time): why, in words; PHP's own words to the console.
  const err = bg.lastRun && bg.lastRun.error;
  logBgFailures(bg);
  const errLine = err
    ? `<p class="adm-warn dupd-small">${escHtml(!err.dataset
      ? t('dupd.bgRunFailed', 'The last run stopped: {why}.', { why: errorText(err.code) })
      : err.fate === 'retry'
        ? t('dupd.bgRunRetry', 'The last run stopped on {name}: {why}. It will be tried again at the next run.', { name: nameOf(err.dataset), why: errorText(err.code) })
        : err.fate === 'failed'
          ? t('dupd.bgRunFailedOn', 'The last run stopped on {name}: {why}. That dataset was set aside; the others go on.', { name: nameOf(err.dataset), why: errorText(err.code) })
          // Taken out of the queue, or already done when the run stopped: nothing became of it.
          : t('dupd.bgRunStoppedOn', 'The last run stopped while working on {name}: {why}.', { name: nameOf(err.dataset), why: errorText(err.code) }))}</p>${techDetails(err.detail, `tech-run|${bg.lastRun.ended || bg.lastRun.at || ''}`)}`
    : '';
  const cli = bg.cliScript ? `php "${bg.cliScript}"` : null;
  const link = _bgLink
    ? `<div class="dupd-bg-code"><code>${escHtml(_bgLink)}</code>${copyButton(_bgLink)}</div>
       <p class="adm-warn dupd-small">${escHtml(t('dupd.bgLinkOnce', 'Copy it now: it is shown only once. Whoever has it can make this server convert the queued datasets, nothing else.'))}</p>`
    : bg.tokenSet
      ? `<p class="adm-muted dupd-small">${escHtml(t('dupd.bgLinkExists', 'An address exists. A new one replaces it.'))}</p>
         <button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="bg-token"><i data-lucide="refresh-cw"></i> ${escHtml(t('dupd.bgNewLink', 'Create a new address'))}</button>
         <button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="bg-token-clear"><i data-lucide="trash-2"></i> ${escHtml(t('dupd.bgForgetLink', 'Forget the address'))}</button>`
      : `<button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="bg-token"><i data-lucide="link"></i> ${escHtml(t('dupd.bgMakeLink', 'Create the address'))}</button>`;
  const setup = bg.runner === 'thread' && bg.active ? '' : `<details class="dupd-fold dupd-bg-setup" data-dupd-fold="bgsetup"${foldOpen('bgsetup', !bg.active)}>
      <summary>${escHtml(t('dupd.bgSetup', 'Convert without keeping this page open'))}</summary>
      ${cli ? `<p class="dupd-small">${escHtml(t('dupd.bgSetupCron', 'With your host\'s scheduled tasks (cron, in its control panel), every 10 minutes:'))}</p>
      <div class="dupd-bg-code"><code>${escHtml(cli)}</code>${copyButton(cli)}</div>` : ''}
      <p class="dupd-small">${escHtml(t('dupd.bgSetupWeb', 'Or with an online cron service (cron-job.org, for example), every 5 minutes, this address:'))}</p>
      ${link}
      <p class="adm-muted dupd-small">${escHtml(t('dupd.bgSetupNote', 'This box says so once a run has come by, a few minutes after the task is set up.'))}</p>
    </details>`;
  const rows = queue.filter((e) => e.state === 'done' || e.state === 'failed').map((e) => {
    const what = e.state === 'done'
      ? t('dupd.bgDone', 'converted in the background (format {v})', { v: e.formatVersion || '?' })
      : `${t('dupd.bgFailed', 'Background conversion stopped')}: ${errorText(e.error)}`;
    return `<li class="${e.state === 'failed' ? 'has-problem' : ''}"><i data-lucide="${e.state === 'done' ? 'check' : 'alert-triangle'}"></i>
      <span class="dupd-done-name">${escHtml(nameOf(e.dataset))}</span><span class="adm-muted dupd-small">${escHtml(what)}</span>
      <button class="adm-btn adm-btn-ghost adm-btn-sm dupd-icon-btn" data-dupd="bg-remove" data-id="${escHtml(e.dataset)}" title="${escHtml(t('dupd.bgDismiss', 'Remove from the list'))}" aria-label="${escHtml(t('dupd.bgDismiss', 'Remove from the list'))}"><i data-lucide="x"></i></button>${e.state === 'failed' ? techDetails(e.detail, `tech-bg:${e.dataset}|${e.finishedAt || ''}`) : ''}</li>`;
  }).join('');
  return `<div class="dupd-bg ${bg.active ? 'is-on' : 'is-off'}">${head}${errLine}${setup}
    ${rows ? `<ul class="dupd-done-list dupd-bg-done">${rows}</ul>` : ''}</div>`;
}

async function bgAdd(id) {
  const ds = dsById(id);
  if (!ds || laneOf(id)) return;
  const r = await api.bgAdd(id, keepPreviousOn());
  if (r.ok && r.data && r.data.ok) {
    toast(t('dupd.bgAdded', '{name} will be converted in the background.', { name: dsName(ds) }), 'success');
  } else {
    toast(t('dupd.bgAddFailed', 'Could not send {name} to the background: {why}', { name: dsName(ds), why: errorText(r.data && r.data.error, r.data && r.data.detail) }), 'error');
  }
  await load();
}

async function bgRemove(id) {
  const r = await api.bgRemove(id);
  if (!(r.ok && r.data && r.data.ok)) toast(t('dupd.bgRemoveFailed', 'Could not change the background queue.'), 'error');
  await load();
}

async function bgToken(clear) {
  const r = clear ? await api.bgTokenClear() : await api.bgToken();
  if (!(r.ok && r.data && r.data.ok)) { toast(t('dupd.bgRemoveFailed', 'Could not change the background queue.'), 'error'); return; }
  _bgLink = clear ? null : bgLinkUrl(r.data.token);
  await load();
}

async function bgCopy(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast(t('dupd.bgCopied', 'Copied.'), 'success');
  } catch (_) {
    window.prompt(t('dupd.bgCopy', 'Copy'), value);
  }
}

/** While datasets convert in the background, the page refreshes their rows now and then (one status read). */
function bgSchedule() {
  const busy = (bgView().queue || []).some((e) => e.state === 'queued' || e.state === 'running');
  if (!busy) {
    if (_bgTimer) { clearInterval(_bgTimer); _bgTimer = null; }
    return;
  }
  if (_bgTimer) return;
  _bgTimer = setInterval(() => {
    const host = root();
    if (!host || host.offsetParent === null || (typeof document !== 'undefined' && document.hidden)) return;
    if (isRunning() || isScanning() || _loading) return;
    load();
  }, BG_REFRESH_MS);
}

function fmtSize(bytes) {
  const gb = (bytes || 0) / (1024 ** 3);
  return gb >= 1 ? `${fmtNum(gb, 1)} ${t('dupd.unitGB', 'GB')}` : fmtMB(bytes);
}

function keepPreviousBox() {
  return `<label class="dupd-keep"><input type="checkbox" data-dupd-keep ${keepPreviousOn() ? 'checked' : ''}>
    <span><b>${escHtml(t('dupd.keepPrev', 'Keep the previous version'))}</b>
    <span class="adm-muted dupd-small dupd-block">${escHtml(t('dupd.keepPrevHint', 'A 3 → 4 or 4 → 5 update keeps the bricks it replaces beside the new ones, so the viewer can show either (Chunk debug tool) and you can compare before and after. It takes as much room again as the bricks of each dataset; delete it below once compared.'))}</span></span></label>`;
}

/** The datasets that kept the brick tree of their 3 → 4 update. */
function previousCard() {
  const kept = datasets().filter((ds) => ds.previous);
  if (!kept.length) return '';
  const total = kept.reduce((n, ds) => n + (Number(ds.previous.bytes) || 0), 0);
  const rows = kept.map((ds) => {
    const href = `${Utils.datasetUrl(ds)}&bricks=previous`;
    return `<li><i data-lucide="history"></i><div class="dupd-prev-name">${escHtml(dsName(ds))}
        <span class="adm-muted dupd-small">${escHtml(t('dupd.prevSize', 'v2 bricks · {size}', { size: fmtSize(ds.previous.bytes) }))}</span></div>
      <a class="adm-btn adm-btn-ghost adm-btn-sm" href="${escHtml(href)}" target="_blank" rel="noopener"><i data-lucide="external-link"></i> ${escHtml(t('dupd.prevOpen', 'Open the previous version'))}</a>
      <button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="drop-prev" data-id="${escHtml(ds.id)}"><i data-lucide="trash-2"></i> ${escHtml(t('dupd.prevDrop', 'Delete'))}</button></li>`;
  }).join('');
  return `<details class="dupd-fold" data-dupd-fold="prev"${foldOpen('prev', true)}><summary>${escHtml(t('dupd.prevKept', 'Previous versions kept ({n})', { n: kept.length }))} <span class="adm-muted">· ${escHtml(fmtSize(total))}</span></summary>
    <ul class="dupd-prev-list">${rows}</ul></details>`;
}

async function dropPrevious(id) {
  const ds = dsById(id);
  if (!confirm(t('dupd.confirmDropPrev', 'Delete the previous version of {name}? The dataset itself stays as it is.', { name: nameOf(id) }))) return;
  const r = await api.dropPrevious(id);
  if (r.ok && r.data && r.data.ok) toast(t('dupd.prevDropped', 'Previous version of {name} deleted.', { name: ds ? dsName(ds) : id }), 'success');
  else toast(t('dupd.prevDropFailed', 'Could not delete the previous version.'), 'error');
  await load();
}

/** A row that just arrived during a scan: it fades in for NEW_MS, however often the list is redrawn meanwhile. */
const NEW_MS = 900;
function arrival(id) {
  const at = _scan && _scan.arrived.get(id);
  const age = at ? Date.now() - at : NEW_MS;
  return age < NEW_MS ? { cls: ' is-new', style: ` style="animation-delay:-${Math.max(0, Math.round(age))}ms"` } : { cls: '', style: '' };
}

function isScanning() { return !!(_scan && _scan.active); }

/** The scan's running count of what it found: to update / up to date / to look at. */
function scanTally() {
  const out = { todo: 0, ok: 0, check: 0 };
  for (const ds of datasets()) {
    if (needsWork(ds)) out.todo++;
    else if (ds.problem) out.check++;
    else out.ok++;
  }
  return out;
}

/** A scan that stopped (the host or the session gave out, or the operator pressed Stop) before reading everything. */
function scanIncomplete() {
  return !!(_scan && !_scan.active && _scan.finishedAt && _scan.state !== 'done' && _scan.state !== 'legacy');
}

function datasetsCard() {
  const scanning = isScanning();
  const incomplete = scanIncomplete();
  const todo = datasets().filter(needsWork);
  const check = datasets().filter((ds) => !needsWork(ds) && ds.problem);
  const done = datasets().filter((ds) => !needsWork(ds) && !ds.problem);
  const idle = todo.filter((ds) => !laneOf(ds.id) && !elsewhere(ds.id) && !bgBusy(ds.id));
  const bulk = idle.length > 1 && !scanning && !incomplete ? `<div class="dupd-bulk"><span class="adm-muted dupd-small">${escHtml(t('dupd.bulk', 'All on:'))}</span>
      ${EXECS.map((x) => `<button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="exec-all" data-exec="${x}"><i data-lucide="${execIcon(x)}"></i> ${escHtml(execName(x))}</button>`).join('')}</div>` : '';
  // While the scan runs, or after one that stopped early, the lists are not final: no "everything is
  // up to date" verdict. The up-to-date fold is open while the scan runs so datasets can be watched arriving.
  const list = todo.length
    ? `<div class="dupd-ds-list">${todo.map(datasetRow).join('')}</div>`
    : scanning
      ? `<p class="adm-muted dupd-small dupd-none-yet">${escHtml(t('dupd.scanNoneYet', 'Nothing to update so far…'))}</p>`
      : incomplete || check.length ? ''
        : `<div class="dupd-empty"><i data-lucide="check-circle-2"></i><p>${escHtml(datasets().length ? t('dupd.allUpToDate', 'Every dataset is in the latest format.') : t('dupd.noDatasets', 'No published volume dataset.'))}</p></div>`;
  const listRow = (ds, problem) => {
    const arr = arrival(ds.id);
    return `<li class="${problem ? 'has-problem' : ''}${arr.cls}"${arr.style}><i data-lucide="${problem ? 'alert-triangle' : 'check'}"></i><span class="dupd-done-name">${escHtml(dsName(ds))}</span><span class="adm-muted dupd-small">${escHtml(typeLabel(ds.type))} · ${escHtml(t('dupd.formatN', 'format {v}', { v: ds.formatVersion || 1 }))}</span>${problem ? `<span class="adm-warn dupd-small dupd-done-why">${escHtml(problemText(ds.problem, ds.problemDetail))}</span>` : ''}</li>`;
  };
  // Datasets with a problem and nothing to convert: listed apart, with the reason, never among the up-to-date ones.
  const toCheck = check.length
    ? `<div class="dupd-check"><h3 class="dupd-check-title"><i data-lucide="alert-triangle"></i>${escHtml(t('dupd.checkListN', 'To check ({n})', { n: check.length }))}</h3>
        <ul class="dupd-done-list dupd-check-list">${check.map((ds) => listRow(ds, true)).join('')}</ul></div>`
    : '';
  const upToDate = done.length && (todo.length || check.length || scanning)
    ? `<details class="dupd-fold" data-dupd-fold="uptodate"${foldOpen('uptodate', scanning)}><summary>${escHtml(t('dupd.upToDateN', 'Up to date ({n})', { n: done.length }))}</summary>
        <ul class="dupd-done-list${scanning ? ' is-live' : ''}">${done.map((ds) => listRow(ds, false)).join('')}</ul></details>`
    : '';
  return `<div class="adm-card dupd-card">
    <div class="adm-card-head"><i data-lucide="database"></i><span>${escHtml(t('dupd.datasets', 'Datasets to update'))}</span>
      <span class="adm-card-count">${escHtml(t('dupd.pendingCount', '{n} to update', { n: todo.length }))}</span>${bulk}</div>
    <div class="adm-card-body">
      ${keepPreviousBox()}
      <div data-dupd-lanes>${laneStrip()}</div>
      ${backgroundBox()}
      ${list}
      ${toCheck}
      ${upToDate}
      ${previousCard()}
    </div>
  </div>`;
}

function infoCard() {
  const migs = registry();
  const log = readLog();
  const logRows = log.map((e) => {
    const when = new Date(e.at).toLocaleString(lang());
    const what = e.ok
      ? t('dupd.logOk', 'format {v} · {units} units · {dur} · {exec}', { v: e.formatVersion, units: e.units, dur: fmtDuration(e.seconds), exec: execName(e.executor) })
      : logFailureText(e);
    return `<li class="${e.ok ? '' : 'is-failed'}"><i data-lucide="${e.ok ? 'check-circle-2' : 'x-circle'}"></i>
      <div><b>${escHtml(e.name || e.dataset)}</b> — ${escHtml(migTitle(e.migration))}
      <span class="adm-muted dupd-small dupd-block">${escHtml(when)} · ${escHtml(what)}</span></div></li>`;
  }).join('');
  return `<div class="adm-card dupd-card">
    <div class="adm-card-body dupd-folds">
      <details class="dupd-fold" data-dupd-fold="formats"${foldOpen('formats', false)}><summary>${escHtml(t('dupd.available', 'Data formats'))} <span class="adm-muted">· ${escHtml(t('dupd.latest', 'latest format {v}', { v: (_status && _status.latest) || '?' }))}</span></summary>
        ${migs.length ? `<ul class="dupd-migs">${migs.map((m) => `
          <li><span class="dupd-chip">${escHtml(String(m.from))} → ${escHtml(String(m.to))}</span>
            <div><b>${escHtml(loc(m.title) || m.id)}</b><p class="adm-muted dupd-small">${escHtml(loc(m.description))}</p></div></li>`).join('')}</ul>`
          : `<p class="adm-muted">${escHtml(t('dupd.noMigrations', 'No data update is defined.'))}</p>`}
      </details>
      <details class="dupd-fold" data-dupd-fold="log"${foldOpen('log', false)}><summary>${escHtml(t('dupd.log', 'History'))} <span class="adm-muted">· ${log.length}</span></summary>
        ${log.length ? `<ul class="dupd-log">${logRows}</ul>
          <button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="clear-log"><i data-lucide="trash-2"></i> ${escHtml(t('dupd.clearLog', 'Clear'))}</button>`
          : `<p class="adm-muted dupd-small">${escHtml(t('dupd.logEmpty', 'Nothing yet.'))}</p>`}
      </details>
    </div>
  </div>`;
}

/** What a row's arrival adds to the markup (the fade-in class and its inline delay): not a change of content. */
const ARRIVAL_MARKUP = / is-new| style="animation-delay:-\d+ms"/g;

/** The control with the keyboard focus inside `root`, as a selector that finds its replacement after a redraw. */
function rememberFocus(root) {
  const a = typeof document !== 'undefined' ? document.activeElement : null;
  if (!a || !a.dataset || typeof root.contains !== 'function' || !root.contains(a)) return null;
  const q = (v) => String(v).replace(/["\\]/g, '\\$&');
  if (a.dataset.dupd) {
    return `[data-dupd="${q(a.dataset.dupd)}"]${a.dataset.id ? `[data-id="${q(a.dataset.id)}"]` : ''}${a.dataset.exec ? `[data-exec="${q(a.dataset.exec)}"]` : ''}`;
  }
  if (a.dataset.dupdKeep !== undefined) return '[data-dupd-keep]';
  const fold = a.parentElement && a.parentElement.dataset && a.parentElement.dataset.dupdFold;
  return fold ? `details[data-dupd-fold="${q(fold)}"] > summary` : null;
}

/**
 * `html` into `node`, unless it only differs by the arrival decoration of rows (a row fading in keeps
 * running its own animation: a redraw every 200 ms would restart it, and would drop the keyboard
 * focus and a half-made click for nothing). The focused control, if any, is focused again after a redraw.
 */
function setInner(node, html) {
  if (!node) return false;
  const sig = html.replace(ARRIVAL_MARKUP, '');
  if (node._dupdSig === sig) return false;
  const focus = rememberFocus(node);
  node._dupdSig = sig;
  node.innerHTML = html;
  refreshIcons(node);
  if (focus && typeof node.querySelector === 'function') {
    const again = node.querySelector(focus);
    if (again && typeof again.focus === 'function') again.focus({ preventScroll: true });
  }
  return true;
}

/**
 * While a scan runs: the page head, the scan card and the lists are redrawn (the speed test and
 * the formats below do not move). Rows that arrived keep their fade-in across redraws (`arrival`).
 */
function paintScan() {
  const host = root();
  if (!host || !_status || !_scan) return;
  for (const [id, at] of _scan.arrived) if (Date.now() - at >= NEW_MS) _scan.arrived.delete(id);
  setInner(host.querySelector('#dupd-head'), pageHeadInner());
  paintScanCard(host.querySelector('#dupd-scan'));
  setInner(host.querySelector('#dupd-datasets'), datasetsCard());
}

/** The scan card, its bar moving from where it was to where it is (the card is redrawn, the bar would jump). */
function paintScanCard(node) {
  if (!node) return;
  const canLook = typeof node.querySelector === 'function';
  const was = canLook ? node.querySelector('.dupd-bar:not(.is-indeterminate) > span') : null;
  const from = was && was.style ? was.style.width : '';
  if (!setInner(node, scanCard()) || !from || !canLook) return;
  const bar = node.querySelector('.dupd-bar:not(.is-indeterminate) > span');
  if (!bar || !bar.style || bar.style.width === from) return;
  const to = bar.style.width;
  bar.style.width = from;
  void bar.offsetWidth;          // the starting width must be laid out before the new one, or there is nothing to animate
  bar.style.width = to;
}

/** Repaints only what moves while units complete: the live part of each row and the lane strip. */
function paintLive() {
  const host = root();
  if (!host) return;
  if (!_status) {
    // Before the listing arrives only the scan card has anything to say (a clock, not a count).
    if (isScanning()) paintScanCard(host.querySelector('#dupd-scan'));
    return;
  }
  if (isScanning()) { paintScan(); return; }
  const byId = new Map(datasets().map((d) => [d.id, d]));
  const log = readLog();
  host.querySelectorAll('[data-dupd-live]').forEach((node) => {
    const ds = byId.get(node.getAttribute('data-dupd-live'));
    if (!ds) return;
    const html = rowLive(ds, log);
    if (html === node._dupdHtml) return;
    node._dupdHtml = html;
    node.innerHTML = html;
    refreshIcons(node);
  });
  const strip = host.querySelector('[data-dupd-lanes]');
  if (strip) {
    const html = laneStrip();
    if (html !== strip._dupdHtml) {
      strip._dupdHtml = html;
      strip.innerHTML = html;
      refreshIcons(strip);
    }
  }
}

/** The title, the sub-title and the buttons of the page; the buttons wait for a scan to end. */
function pageHeadInner() {
  const scanning = isScanning() || scanIncomplete();   // a scan that stopped early leaves a partial list: not a basis for "all"
  const idle = datasets().filter((ds) => needsWork(ds) && !laneOf(ds.id) && !elsewhere(ds.id) && !bgBusy(ds.id) && execOf(ds));
  const lanesBtn = isRunning()
    ? `<button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="pause"><i data-lucide="pause"></i> ${escHtml(t('dupd.pauseAll', 'Pause'))}</button>`
    : isPaused() ? `<button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="resume"><i data-lucide="play"></i> ${escHtml(t('dupd.resumeAll', 'Resume'))}</button>` : '';
  return `<div>
        <h2 class="adm-page-title">${escHtml(t('dupd.title', 'Data updates'))}</h2>
        <p class="adm-page-sub">${escHtml(t('dupd.sub', 'Bring published datasets up to the current data format. Choose for each dataset whether this browser or the server converts it: two datasets on different executors are converted at the same time. The original data is never modified, and an update can be paused and resumed at any time.'))}</p>
      </div>
      <div class="dupd-row">
        <button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="refresh" title="${escHtml(t('dupd.refresh', 'Refresh'))}" ${isScanning() ? 'disabled' : ''}><i data-lucide="refresh-cw"></i> ${escHtml(t('dupd.refresh', 'Refresh'))}</button>
        ${lanesBtn}
        <button class="adm-btn adm-btn-accent" data-dupd="update-all" ${idle.length && !scanning ? '' : 'disabled'}><i data-lucide="download"></i> ${escHtml(idle.length && !scanning ? t('dupd.updateAllN', 'Update all ({n})', { n: idle.length }) : t('dupd.updateAll', 'Update all'))}</button>
      </div>`;
}

/** A progress bar for a scan: determinate once the listing says how many datasets there are. */
function scanBar(pct, determinate) {
  const label = escHtml(t('dupd.scanAria', 'Scan progress'));
  if (!determinate) return `<div class="dupd-bar is-run is-indeterminate" role="progressbar" aria-label="${label}"><span></span></div>`;
  const p = Math.max(0, Math.min(100, pct || 0));
  return `<div class="dupd-bar is-run" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.toFixed(0)}"><span style="width:${p.toFixed(2)}%"></span></div>`;
}

/**
 * The scan's own card: a progress bar that is exact (datasets read / datasets listed), the name of
 * the dataset being read, and what has been found so far. When it ends it shrinks to one line.
 */
function scanCard() {
  const s = _scan;
  if (!s) return '';
  const tally = _status ? scanTally() : { todo: 0, ok: 0, check: 0 };
  const pills = `<span class="dupd-tally is-todo"><i data-lucide="download"></i>${escHtml(t('dupd.pendingCount', '{n} to update', { n: tally.todo }))}</span>
      <span class="dupd-tally is-ok"><i data-lucide="check"></i>${escHtml(t('dupd.scanOkN', '{n} up to date', { n: tally.ok }))}</span>
      ${tally.check ? `<span class="dupd-tally is-warn"><i data-lucide="alert-triangle"></i>${escHtml(t('dupd.scanCheckN', '{n} to check', { n: tally.check }))}</span>` : ''}`;
  if (s.active) {
    const determinate = s.phase === 'scanning' && s.total > 0;
    const done = Math.min(s.done, s.total);
    const pct = determinate ? (100 * done) / s.total : 0;
    const paced = !!netGovernor.holding;
    // The time left is only worth saying while the host answers at its own pace.
    const eta = determinate && !paced && s.readStartedAt ? scanEta(done, s.total, Date.now() - s.readStartedAt) : null;
    let now;
    if (!determinate) {
      now = `<span class="spinner spinner-sm"></span><span>${escHtml(s.legacy ? t('dupd.scanLegacy', 'Reading the datasets…') : t('dupd.scanListing', 'Listing the datasets…'))}</span>`;
    } else if (s.batch.length) {
      const first = s.batch[0];
      now = `<span class="spinner spinner-sm"></span><span class="adm-muted">${escHtml(t('dupd.scanNow', 'Now reading'))}</span>
        <b class="dupd-scan-name">${escHtml(first.folder || first.id)}</b>
        <span class="adm-muted dupd-small">${escHtml(s.batch.length > 1 ? t('dupd.scanMore', '+ {n} more', { n: s.batch.length - 1 }) : typeLabel(first.type))}</span>`;
    } else {
      now = `<span class="spinner spinner-sm"></span><span>${escHtml(t('dupd.scanListing', 'Listing the datasets…'))}</span>`;
    }
    return `<section class="adm-card dupd-card dupd-scan is-active" aria-busy="true">
      <div class="adm-card-head"><i data-lucide="scan-search"></i><span>${escHtml(t('dupd.scanTitle', 'Scanning the datasets'))}</span>
        <span class="adm-card-count">${determinate ? `${done} / ${s.total} · ${fmtNum(pct, 0)} %` : ''}</span>
        ${s.legacy ? '' : `<button class="adm-btn adm-btn-ghost adm-btn-sm dupd-scan-stop" data-dupd="scan-stop" ${s.cancelled ? 'disabled' : ''}><i data-lucide="x"></i> ${escHtml(t('dupd.scanStop', 'Stop'))}</button>`}</div>
      <div class="adm-card-body">
        ${scanBar(pct, determinate)}
        <div class="dupd-scan-now">${now}</div>
        <div class="dupd-scan-foot"><div class="dupd-tallies">${pills}</div>
          ${eta !== null ? `<span class="adm-muted dupd-small">${escHtml(t('dupd.etaLeft', '{t} left', { t: fmtDuration(eta) }))}</span>` : ''}</div>
        ${paced ? `<p class="adm-muted dupd-small dupd-note"><i data-lucide="timer"></i>${escHtml(t('dupd.paced', 'The host is answering slowly: requests are paced down so that it does not block this address.'))}</p>` : ''}
      </div></section>`;
  }
  if (!s.finishedAt || !_status) return '';
  const secs = (s.finishedAt - s.startedAt) / 1000;
  const names = s.failed.slice(0, 4).map((f) => f.item.folder || f.item.id).join(', ') + (s.failed.length > 4 ? '…' : '');
  const warn = (text) => `<p class="adm-warn dupd-small dupd-scan-failed"><i data-lucide="alert-triangle"></i>${escHtml(text)}</p>`;
  const failed = s.failed.length
    ? warn(s.failed.length === 1
      ? t('dupd.scanFailedOne', 'A dataset could not be read ({names}). Refresh to try again.', { names })
      : t('dupd.scanFailedN', '{n} datasets could not be read ({names}). Refresh to try again.', { n: s.failed.length, names }))
    : '';
  if (scanIncomplete()) {
    // Never the success line: what was not read is not "read", and the lists below are not the whole catalogue.
    return `<div class="dupd-scan-done is-stopped" role="status"><i data-lucide="alert-triangle"></i>
      <span>${escHtml(s.total > 0
        ? t('dupd.scanStopped', 'Scan stopped after {done} of {total} datasets. Refresh to read the rest.', { done: Math.min(s.done, s.total), total: s.total })
        : t('dupd.loadFailed', 'Could not read the update status ({status}).', { status: s.status || t('dupd.network', 'network') }))}</span>
      <div class="dupd-tallies">${pills}</div></div>${failed}`;
  }
  // Datasets read: the listed ones, less those that could not be read and those removed meanwhile.
  const read = Math.max(0, s.total - s.failed.length - s.gone);
  return `<div class="dupd-scan-done" role="status"><i data-lucide="check-circle-2"></i>
      <span>${escHtml(read === 1
        ? t('dupd.scanDoneOne', '1 dataset read in {t}', { t: fmtDuration(secs) })
        : t('dupd.scanDone', '{n} datasets read in {t}', { n: read, t: fmtDuration(secs) }))}</span>
      <div class="dupd-tallies">${pills}</div></div>${failed}`;
}

function paint() {
  const host = root();
  if (!host) return;
  if (!_status) {
    host.innerHTML = _loadError
      ? `<div class="adm-card"><div class="adm-card-body"><p class="adm-error">${escHtml(_loadError)}</p>
         <button class="adm-btn adm-btn-ghost adm-btn-sm" data-dupd="refresh">${escHtml(t('dupd.refresh', 'Refresh'))}</button></div></div>`
      : isScanning()
        ? `<div class="adm-page-head" id="dupd-head">${pageHeadInner()}</div><div id="dupd-scan">${scanCard()}</div>`
        : '<div class="adm-loading"><span class="spinner"></span></div>';
    refreshIcons(host);
    return;
  }
  if (_scan) for (const [id, at] of _scan.arrived) if (Date.now() - at >= NEW_MS) _scan.arrived.delete(id);
  host.innerHTML = `
    <div class="adm-page-head" id="dupd-head">${pageHeadInner()}</div>
    <div id="dupd-scan">${scanCard()}</div>
    <div id="dupd-datasets">${datasetsCard()}</div>
    <section class="adm-card dupd-card dupd-speed" id="dupd-speed">${speedCard()}</section>
    ${infoCard()}`;
  refreshIcons(host);
  bgSchedule();
}

/**
 * The tab's visible read, on opening and on Refresh: every dataset is named at once, then read a
 * few at a time while the page shows how far it is, the dataset being read, and the "to update" /
 * "up to date" lists filling up as each row arrives (js/pages/admin/dupd-scan.js). A second scan
 * keeps the rows already on screen until their dataset has been read again. Resolves when it ends.
 */
function scanAll() {
  if (isScanning()) return _scan.promise;
  const scan = {
    id: ++_scanSeq, active: true, state: 'running', phase: 'listing', total: 0, done: 0, gone: 0, batch: [], legacy: false,
    cancelled: false, status: 0, startedAt: Date.now(), readStartedAt: 0, finishedAt: 0, failed: [], order: new Map(),
    arrived: new Map(), promise: null,
  };
  _scan = scan;
  _loadError = null;
  scan.promise = runVisibleScan(scan)
    .catch((err) => {
      console.error('Data updates scan failed:', err);
      scan.state = 'error';
      if (!_status) _loadError = t('dupd.loadFailed', 'Could not read the update status ({status}).', { status: t('dupd.network', 'network') });
    })
    .finally(() => {
      scan.active = false;
      scan.batch = [];
      scan.finishedAt = Date.now();
      paint();
      // An event (a job finishing) asked for a silent read while the scan ran: it goes now, so the
      // rows reflect the latest state rather than what the scan read before the event. The scan's
      // promise covers it: whoever waited for fresh rows gets them.
      if (_reloadAfterScan) { _reloadAfterScan = false; return load(); }
      return undefined;
    });
  paint();
  return scan.promise;
}

async function runVisibleScan(scan) {
  while (_loading) await new Promise((res) => setTimeout(res, 100));   // a silent read in flight finishes first
  const sync = (st) => { scan.done = st.done; scan.total = st.total; };
  const out = await runScan({
    api,
    shouldStop: () => _scan !== scan || scan.cancelled,
    onList: (data, items, st) => {
      sync(st);
      scan.order = new Map(items.map((d, i) => [d.id, i]));
      scan.phase = 'scanning';
      _status = { ...data, datasets: keepListed(datasets(), scan.order) };
      probeBrowser();
      paint();
    },
    onScanning: (batch, st) => {
      sync(st);
      scan.batch = batch;
      if (!scan.readStartedAt) scan.readStartedAt = Date.now();
      schedulePaint();
    },
    onRow: (row, _item, st) => {
      sync(st);
      if (row.problem) console.error('Data updates:', row.id, row.problem, row.problemDetail || '');
      if (!_status.datasets.some((d) => d.id === row.id)) scan.arrived.set(row.id, Date.now());
      placeRow(_status.datasets, scan.order, row);
      schedulePaint();
    },
    onGone: (item, st) => {
      sync(st);
      scan.gone++;
      _status.datasets = _status.datasets.filter((d) => d.id !== item.id);
      schedulePaint();
    },
    onFail: (item, why, st) => {
      sync(st);
      scan.failed.push({ item, ...why });
      console.error('Data updates: could not read', item.id, why);
      schedulePaint();
    },
  });
  scan.state = out.state;
  scan.status = out.status || 0;
  if (out.state === 'legacy') {
    // A server that predates the scan (an update still landing, a stale opcache): the one-shot read.
    scan.legacy = true;
    paint();
    await loadOnce();
    scan.total = scan.done = datasets().length;
    scan.gone = 0;
  } else if (out.state === 'error') {
    console.error('Data updates scan stopped:', out.status, out.code);
    const msg = t('dupd.loadFailed', 'Could not read the update status ({status}).', { status: out.status || t('dupd.network', 'network') });
    if (_status) toast(msg, 'error'); else _loadError = msg;
  }
  scan.failed = out.failed.length ? out.failed : scan.failed;
}

let _reloadAgain = false;
let _loadPromise = null;

/** A read asked for while another runs is not dropped: one more pass follows it. */
async function load() {
  // A scan reads everything itself; an event that wants fresh rows waits for it, then reads again.
  if (isScanning()) {
    _reloadAfterScan = true;
    return _scan.promise;
  }
  if (_loading) {
    _reloadAgain = true;
    return _loadPromise;
  }
  _loading = true;
  _loadPromise = (async () => {
    try {
      do {
        _reloadAgain = false;
        await loadOnce();
      } while (_reloadAgain);
    } finally {
      _loading = false;
      _loadPromise = null;
    }
  })();
  return _loadPromise;
}

async function loadOnce() {
  try {
    // A PHP host with a cold row cache answers `partial` (rows finished so far); asking again
    // continues from the cached rows, so the list fills in instead of timing out.
    for (let pass = 0; pass < 40; pass++) {
      const r = await api.status();
      if (r.ok && r.data && Array.isArray(r.data.datasets)) {
        _status = r.data;
        _loadError = null;
        if (pass === 0) probeBrowser();
        if (!r.data.partial) break;
        paint();
      } else {
        _loadError = t('dupd.loadFailed', 'Could not read the update status ({status}).', { status: r.status || t('dupd.network', 'network') });
        break;
      }
    }
  } finally {
    paint();
  }
}

function bindRoot() {
  const host = root();
  if (!host || host.dataset.bound) return;
  host.dataset.bound = '1';
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dupd]');
    if (!b || b.disabled) return;
    const id = b.dataset.id;
    switch (b.dataset.dupd) {
      case 'refresh': scanAll(); break;
      case 'scan-stop': if (isScanning()) { _scan.cancelled = true; schedulePaint(); } break;
      case 'update-all': updateDatasets(null); break;
      case 'update': updateDatasets([id]); break;
      case 'retry': retryDataset(id); break;
      case 'cancel': cancelDataset(id); break;
      case 'pause': pauseAll(); break;
      case 'resume': resumeAll(); break;
      case 'speed': runSpeed(); break;
      case 'exec': {
        const ds = dsById(id);
        if (ds && !laneOf(id) && canUse(b.dataset.exec, ds)) { setDsExec(id, b.dataset.exec); paint(); }
        break;
      }
      case 'exec-all':
        for (const ds of datasets()) if (needsWork(ds) && !laneOf(ds.id) && canUse(b.dataset.exec, ds)) dsExec()[ds.id] = b.dataset.exec;
        storageSet(DS_EXEC_KEY, JSON.stringify(dsExec()));
        paint();
        break;
      case 'clear-log': storageSet(LOG_KEY, '[]'); paint(); break;
      case 'drop-prev': dropPrevious(id); break;
      case 'bg-add': bgAdd(id); break;
      case 'bg-remove': bgRemove(id); break;
      case 'bg-token': bgToken(false); break;
      case 'bg-token-clear': bgToken(true); break;
      case 'bg-copy': bgCopy(b.dataset.copy || ''); break;
      default: break;
    }
  });
  // toggle does not bubble: capture it at the root.
  host.addEventListener('toggle', (e) => {
    const d = e.target;
    const key = d && d.dataset && d.dataset.dupdFold;
    if (!key || d.open === _foldRendered.get(key)) return;
    _foldOpen.set(key, d.open);
    _foldRendered.set(key, d.open);   // what the page shows now: the next toggle is judged against it
  }, true);
  host.addEventListener('change', (e) => {
    const box = e.target.closest('[data-dupd-keep]');
    if (box) storageSet(KEEP_PREV_KEY, box.checked ? '1' : '0');
  });
}

export const DatasetUpdatesTab = {
  mount() { bindRoot(); paint(); },
  // Coming back while updates RUN: the rows are kept fresh by the lanes' own events, and a scan of
  // every dataset beside them would only add requests. Otherwise (idle, or paused lanes whose rows
  // nobody refreshes) the tab reads everything, visibly.
  activate() { bindRoot(); if (_status && isRunning()) load(); else scanAll(); },
  relabel() { paint(); },
};
