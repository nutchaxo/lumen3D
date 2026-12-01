/**
 * Admin SPA — dataset import orchestrator
 * =======================================
 * The single owner of an in-flight import. Lives at module scope, so it survives
 * every tab switch in the SPA: the Import tab and the floating dock are just two
 * views onto this state, and closing either one changes nothing about the
 * transfer. Only leaving the page can stop it — which is what the navigation
 * guard in shell.js exists to catch.
 *
 * Division of labour
 * ------------------
 *   this module   folder walk, dataset grouping, planning, ordering, state,
 *                 speed/ETA, pause/resume, publish
 *   upload-worker every byte: slice reads, SHA-256, chunk POSTs (Rule 1.2 — the
 *                 main thread never touches file data, so the 3D preview keeps
 *                 its frame rate while gigabytes stream out)
 *   upload_staging.py / _upload_lib.php   the authority on what is allowed to
 *                 land, what has already landed, and when a dataset may publish
 *
 * Nothing decided here is trusted server-side. The client groups files into
 * datasets and guesses their type because it can cheaply read metadata.json; the
 * server re-derives every one of those claims against its own closed allowlist.
 */

'use strict';

import {
  API_UPLOAD, Utils, apiFetch, apiFetchStatus, getCsrf, onCsrfChange, refreshCsrf, fmtBytes, t,
} from './shared.js';

// ── Model ──────────────────────────────────────────────────────────────────────

const PHASE_IDLE = 'idle';
const PHASE_SCANNING = 'scanning';
const PHASE_PLANNING = 'planning';
const PHASE_UPLOADING = 'uploading';
const PHASE_PAUSED = 'paused';
const PHASE_DONE = 'done';

// Dataset states, mirrored from the server (upload_staging.py):
//   uploading — core files missing; not openable, not editable
//   editable  — metadata + manifest + coarsest LOD in; openable at low res
//   staged    — everything in and validated; publishable
//   stalled   — untouched past the grace period; awaiting a re-drop before GC
// The server's disk cannot hold the drop (plan refusal) or filled up mid-transfer
// (507). Sizes are what the server reported; an unknown one reads as "?".
function insufficientDiskMessage(needed, free) {
  const fmt = (n) => (Number.isFinite(n) && n >= 0 ? formatBytes(n) : '?');
  return t('upl.insufficientDisk', `Espace disque insuffisant sur le serveur (${fmt(needed)} requis, ${fmt(free)} libres)`,
           { needed: fmt(needed), free: fmt(free) });
}

export const DS_UPLOADING = 'uploading';
export const DS_EDITABLE = 'editable';
export const DS_STAGED = 'staged';
export const DS_STALLED = 'stalled';

const _listeners = new Set();
let _worker = null;
// True from an enqueue until the worker reports `idle` (or dies, or is aborted):
// whether bytes are still owed, whatever the phase a second drop is passing through.
let _workerActive = false;
// The worker went idle while a later drop was being scanned or planned (its `idle`
// was not the end of that run): the run that resumes the phase owes the wrap-up.
let _idleDuringRun = false;

// Ceiling on the chunk size once a chunk was refused as too large. A reverse proxy's
// body limit (nginx client_max_body_size, a WAF) is invisible to `limits`, which
// would otherwise put the refused size back on the next attempt. Kept for the tab's
// session: a reload must not start over at the size that cannot get through.
const MIN_CHUNK = 262144;
const CEILING_KEY = 'lumen3d.upload.chunkCeiling';
let _chunkCeiling = (() => {
  try {
    const v = Number(sessionStorage.getItem(CEILING_KEY));
    return Number.isFinite(v) && v >= MIN_CHUNK ? Math.floor(v) : null;
  } catch (_) { return null; }
})();

function lowerChunkCeiling(bytes) {
  const next = Math.max(MIN_CHUNK, Math.floor(bytes));
  if (_chunkCeiling !== null && _chunkCeiling <= next) return _chunkCeiling;
  _chunkCeiling = next;
  try { sessionStorage.setItem(CEILING_KEY, String(next)); } catch (_) { /* storage off: this page only */ }
  return next;
}

function cappedChunkSize(n) {
  return _chunkCeiling === null ? n : Math.min(n, _chunkCeiling);
}

const _state = {
  phase: PHASE_IDLE,
  datasets: [],          // live import model, keyed by `<type>/<folder>`
  staged: [],            // server-side view (includes imports from earlier sessions)
  rejected: [],          // paths refused by the allowlist, across the whole drop
  totalBytes: 0,         // derived from datasets[] — see recomputeTotals()
  sentBytes: 0,          // idem; includes bytes the plan found already stored
  speed: 0,              // bytes/s, smoothed
  etaS: null,
  error: null,
  failed: [],            // files that exhausted their retries in this run: [{ ds, path, reason }]
  network: 'online',     // 'offline' while the worker waits for the link to come back
  chunkSize: 8388608,
  parallel: 4,
  backend: null,
  staleAfterS: 604800,
};

export function getState() { return _state; }
export function subscribe(fn) { _listeners.add(fn); return () => _listeners.delete(fn); }
function emit() { _listeners.forEach((fn) => { try { fn(_state); } catch (_) { /* view error */ } }); }

function inPrepPhase() { return _state.phase === PHASE_SCANNING || _state.phase === PHASE_PLANNING; }
// A pause asked during the scan or the plan is honoured at the enqueue, but the UI must offer Resume now.
function pausePending() { return _pauseRequested && inPrepPhase(); }
export function isBusy() {
  return (inPrepPhase() && !_pauseRequested) || _state.phase === PHASE_UPLOADING;
}
export function isPaused() { return _state.phase === PHASE_PAUSED || pausePending(); }
export function hasFailed() { return _state.failed.length > 0 && !isBusy(); }
/** True while bytes are in flight OR parked mid-transfer — what the exit guard asks. */
export function hasUnfinishedWork() {
  return isBusy() || pausePending() || (_state.phase === PHASE_PAUSED && _state.sentBytes < _state.totalBytes);
}

// ── Folder walk ────────────────────────────────────────────────────────────────

const MAX_ENTRIES = 400000;
// Files resolved to File handles at once. `entry.file()` is an async round-trip to
// the OS per file; one at a time, a 100k-pack dataset spends minutes before the
// first byte moves.
const WALK_PARALLEL = 8;

/**
 * Read a dropped DataTransfer into `[{ path, file }]` with paths relative to the
 * drop.
 *
 * webkitGetAsEntry is the only API that survives a *folder* drop in every current
 * browser (showDirectoryPicker is Chromium-only and needs a click, not a drop).
 * The directory reader hands back at most ~100 entries per call, so each
 * directory must be drained in a loop until it returns empty — reading it once
 * silently truncates a dataset to its first 100 packs.
 */
export async function readDataTransfer(dataTransfer) {
  const roots = [];
  const items = Array.from(dataTransfer.items || []);
  for (const item of items) {
    if (item.kind !== 'file') continue;
    const entry = item.webkitGetAsEntry?.();
    if (entry) roots.push(entry);
  }
  if (!roots.length) {
    // No directory support (or plain files dropped): fall back to the file list.
    return Array.from(dataTransfer.files || []).map((file) => ({ path: file.name, file }));
  }
  // `skipped` counts what could NOT be read (a file the OS refused, a directory
  // whose listing failed, anything past MAX_ENTRIES): the import must tell the
  // operator, otherwise a half-read dataset only fails validation hours later.
  const out = [];
  out.skipped = 0;
  for (const root of roots) await walkEntry(root, root.name, out);
  return out;
}

async function walkEntry(entry, path, out) {
  if (out.length >= MAX_ENTRIES) { out.skipped++; return; }
  if (entry.isFile) {
    const file = await new Promise((resolve) => entry.file(resolve, (err) => {
      console.warn('[import] unreadable file:', path, err && (err.name || err.message || err));
      resolve(null);
    }));
    if (file) out.push({ path, file }); else out.skipped++;
    return;
  }
  if (!entry.isDirectory) return;
  const reader = entry.createReader();
  for (;;) {
    const batch = await new Promise((resolve) => reader.readEntries(resolve, (err) => {
      console.warn('[import] unreadable folder:', path, err && (err.name || err.message || err));
      out.skipped++;
      resolve([]);
    }));
    if (!batch.length) break;      // drained — a single readEntries call caps at ~100
    const files = batch.filter((c) => c.isFile);
    const dirs = batch.filter((c) => !c.isFile);
    for (let i = 0; i < files.length; i += WALK_PARALLEL) {
      await Promise.all(files.slice(i, i + WALK_PARALLEL).map((c) => walkEntry(c, `${path}/${c.name}`, out)));
    }
    for (const d of dirs) await walkEntry(d, `${path}/${d.name}`, out);
  }
}

/** `<input type="file" webkitdirectory>` → the same shape as readDataTransfer. */
export function readFileInput(fileList) {
  const out = Array.from(fileList || []).map((file) => ({
    path: file.webkitRelativePath || file.name, file,
  }));
  out.skipped = 0;
  return out;
}

// ── Grouping ───────────────────────────────────────────────────────────────────

// The canonical type vocabulary, read from the single client-side source
// (js/core/utils.js) rather than copied: a type is simultaneously the directory
// under uploads/staging/ and DATA_WEB/, the journal key and the dataset id, so a
// second list here could only ever drift out of agreement with the server.
const knownTypes = () => (Utils && Array.isArray(Utils.DATASET_TYPES)) ? Utils.DATASET_TYPES : [];

/**
 * Split a flat file listing into datasets.
 *
 * Every `metadata.json` marks a dataset root, wherever it sits in the tree. That
 * single rule covers all three shapes an operator may drop, which is what makes
 * the import forgiving of how they organise their disk:
 *   DATA_WEB/                 → many datasets across every type
 *   3d/                       → many datasets of one type
 *   <dataset>/                → exactly one
 * The dataset TYPE comes from metadata.json itself (parsed here), so a dataset
 * dropped on its own — with no type folder above it to name it — is still filed
 * correctly. The parent directory name is only a fallback.
 *
 * A dataset whose type is neither declared nor implied by its parent folder is
 * REFUSED, never defaulted: the type decides the staging directory, the journal
 * key, the published directory and the page the dataset opens in, so a guess
 * would file it somewhere the operator never asked for and only surface hours
 * into the transfer.
 */
export async function groupIntoDatasets(entries) {
  const byPath = new Map(entries.map((e) => [e.path, e]));
  const roots = [];
  for (const { path } of entries) {
    if (!path.endsWith('metadata.json')) continue;
    const parts = path.split('/');
    if (parts[parts.length - 1] !== 'metadata.json') continue;
    roots.push(parts.slice(0, -1).join('/'));
  }
  // Deepest first, so a dataset nested under another candidate root wins its files.
  roots.sort((a, b) => b.split('/').length - a.split('/').length);

  // One pass over the entries: each belongs to its DEEPEST ancestor root. (Filtering
  // the whole listing once per root was O(roots x entries).)
  const rootSet = new Set(roots);
  const filesByRoot = new Map();
  for (const e of entries) {
    const parts = e.path.split('/');
    for (let k = parts.length - 1; k >= 0; k--) {
      const cand = parts.slice(0, k).join('/');
      if (!rootSet.has(cand)) continue;
      let bucket = filesByRoot.get(cand);
      if (!bucket) filesByRoot.set(cand, (bucket = []));
      bucket.push(e);
      break;
    }
  }

  const datasets = [];
  const untyped = [];
  const claimed = new Set();
  let flatDrop = false;
  for (const root of roots) {
    const prefix = root ? `${root}/` : '';
    const files = (filesByRoot.get(root) || []).filter((e) => !claimed.has(e.path));
    if (!files.length) continue;

    const segments = root.split('/').filter(Boolean);
    const folder = segments[segments.length - 1] || '';
    const parentDir = segments.length >= 2 ? segments[segments.length - 2] : '';
    // A metadata.json at the very top of the drop means we got a flat file list
    // rather than a folder — the operator selected files instead of a directory,
    // or the browser gave no directory entry. There is no folder name to file the
    // dataset under, so say so plainly instead of failing later on an empty id.
    if (!folder) { flatDrop = true; continue; }

    const known = knownTypes();
    let type = known.includes(parentDir) ? parentDir : null;
    const metaEntry = byPath.get(`${prefix}metadata.json`);
    const meta = metaEntry ? await readJsonFile(metaEntry.file) : null;
    if (meta && known.includes(meta.type)) type = meta.type;

    files.forEach((e) => claimed.add(e.path));
    if (!type) {
      // Claimed above so these files are reported once, as a dataset with an
      // unusable type — not a second time as loose files outside a dataset.
      untyped.push({ folder, declared: (meta && typeof meta.type === 'string') ? meta.type : '' });
      continue;
    }
    datasets.push({
      type, folder,
      name: (meta && meta.name) || folder,
      stage: meta ? meta.stage || null : null,
      files: files.map((e) => ({ path: e.path.slice(prefix.length), size: e.file.size, file: e.file })),
    });
  }

  const orphans = entries.filter((e) => !claimed.has(e.path)).map((e) => e.path);
  return { datasets, orphans, flatDrop, untyped };
}

async function readJsonFile(file) {
  try {
    if (file.size > 8 * 1024 * 1024) return null;
    return JSON.parse(await file.text());
  } catch (_) { return null; }
}

// ── Totals ─────────────────────────────────────────────────────────────────────
// The per-dataset counters are the source of truth and the global figures are
// derived from them. Accumulating a separate global from the worker's own running
// total looked simpler but was wrong the moment a SECOND folder was dropped in the
// same session: the worker's counter spans its whole lifetime while the global
// target is per-import, so the bar read past 100% ("129 Mo / 86 Mo").

function upsertDataset(entry) {
  const i = _state.datasets.findIndex((d) => d.key === entry.key);
  if (i === -1) { _state.datasets.push(entry); return; }
  // A re-drop of a dataset already in the model refreshes the server-derived
  // fields but must never rewind progress this session already made.
  const prev = _state.datasets[i];
  _state.datasets[i] = { ...entry, receivedBytes: Math.max(prev.receivedBytes, entry.receivedBytes) };
}

function recomputeTotals() {
  _state.totalBytes = _state.datasets.reduce((s, d) => s + (d.totalBytes || 0), 0);
  _state.sentBytes = _state.datasets.reduce((s, d) => s + (d.receivedBytes || 0), 0);
}

// ── Import run ─────────────────────────────────────────────────────────────────

/**
 * Plan and start (or resume) an import.
 *
 * Re-dropping a folder after a failure runs this same path: the server's plan
 * answers with the exact chunks still missing, whole files already stored are
 * skipped, and datasets already published are reported so they are not sent
 * again. Nothing about a resume is a special case here.
 */
let _lastEntries = null;
// Bumped by every drop and by cancelAll: a drop still scanning or planning when
// the generation moves on has been stopped (or superseded) and must not start a transfer.
let _runGen = 0;
// Pause asked while a drop is still being scanned or planned: honoured at the enqueue.
let _pauseRequested = false;
// Bumped by cancelAll so a csrf refresh loop of a cancelled run stops.
let _csrfEpoch = 0;
// Datasets the operator deleted: a retry of the same drop must not send them again.
const _discardedKeys = new Set();

export async function startImport(entries, options = {}) {
  // Without SubtleCrypto (plain http on a host other than localhost) no chunk can
  // be hashed: say so once, up front, instead of failing every file in turn.
  if (!(typeof window !== 'undefined' && window.isSecureContext !== false
        && typeof crypto !== 'undefined' && crypto.subtle)) {
    _state.error = t('upl.errInsecure', 'Les imports exigent une connexion sécurisée (HTTPS, ou localhost) : ce navigateur ne peut pas calculer les empreintes de contrôle en HTTP simple.');
    emit();
    return { ok: false };
  }
  // A drop while the transfer is paused: the new files join the paused queue, and
  // dropping them is an explicit request to go on.
  const wasPaused = _state.phase === PHASE_PAUSED;
  // A drop while an earlier transfer still runs must hand that transfer its phase
  // back when it ends without jobs of its own; the earlier transfer may also have
  // finished during the scan, in which case its wrap-up is owed here. Decided when
  // the drop ends, not when it starts.
  _idleDuringRun = false;
  const settlePhase = async (quiet) => {
    const pauseAsked = _pauseRequested;
    _pauseRequested = false;
    if (wasPaused || (pauseAsked && _workerActive)) return PHASE_PAUSED;
    if (_workerActive) return PHASE_UPLOADING;
    if (_idleDuringRun) {
      _idleDuringRun = false;
      _state.speed = 0;
      _state.etaS = null;
      // The nothing-to-do path refreshes the staged list itself.
      if (quiet !== PHASE_DONE) await refreshStaged();
    }
    return quiet;
  };
  const gen = ++_runGen;
  const cancelled = () => gen !== _runGen;
  if (!options.retry) _discardedKeys.clear();
  _lastEntries = entries;
  _state.phase = PHASE_SCANNING;
  _state.error = null;
  _state.failed = [];
  emit();

  const limits = await apiFetch(`${API_UPLOAD}?action=limits`);
  if (cancelled()) return { ok: false, cancelled: true };
  if (limits && limits.ok) {
    _state.chunkSize = limits.chunkSize || _state.chunkSize;
    _state.parallel = limits.parallel || _state.parallel;
    _state.backend = limits.backend || null;
    _state.staleAfterS = limits.staleAfterS || _state.staleAfterS;
  }
  _state.chunkSize = cappedChunkSize(_state.chunkSize);

  const grouped = await groupIntoDatasets(entries);
  if (cancelled()) return { ok: false, cancelled: true };
  const { orphans, flatDrop, untyped } = grouped;
  const datasets = options.retry
    ? grouped.datasets.filter((d) => !_discardedKeys.has(`${d.type}/${d.folder}`))
    : grouped.datasets;
  // Set here rather than after the plan so a drop that yields nothing still
  // tells the operator exactly which folders were refused and why.
  _state.rejected = [
    ...orphans.map((p) => ({ path: p, reason: 'outside_dataset' })),
    ...untyped.map((u) => ({ path: u.folder, reason: 'unknown_type' })),
  ];
  if (!datasets.length) {
    _state.phase = await settlePhase(PHASE_IDLE);
    if (cancelled()) return { ok: false, cancelled: true };
    if (untyped.length) {
      const u = untyped[0];
      _state.error = u.declared
        ? t('upl.errBadType', `Type de dataset inconnu : « ${u.folder} » déclare "${u.declared}" (attendu : ${knownTypes().join(', ')}).`,
            { folder: u.folder, declared: u.declared, types: knownTypes().join(', ') })
        : t('upl.errNoType', `Type de dataset introuvable pour « ${u.folder} » : son metadata.json doit déclarer "type" (${knownTypes().join(', ')}), ou le dossier doit être déposé dans son dossier de type.`,
            { folder: u.folder, types: knownTypes().join(', ') });
    } else {
      _state.error = flatDrop
        ? t('upl.errFlatDrop', 'Déposez le DOSSIER du dataset, pas son contenu : le nom du dossier est l\'identifiant du dataset.')
        : t('upl.errNoDataset', 'Aucun dataset trouvé : le dossier doit contenir un metadata.json.');
    }
    emit();
    return { ok: false };
  }

  _state.phase = PHASE_PLANNING;
  emit();

  // One request per dataset: the plan lists every file with its size, and the body
  // of a large drop in a single request can exceed the host's post_max_size.
  const planned = [];
  for (const d of datasets) {
    const plan = await apiFetchStatus(`${API_UPLOAD}?action=plan`, {
      method: 'POST',
      body: JSON.stringify({
        chunkSize: _state.chunkSize,
        datasets: [{ type: d.type, folder: d.folder, files: d.files.map((f) => ({ path: f.path, size: f.size })) }],
      }),
    });
    if (cancelled()) return { ok: false, cancelled: true };
    if (!plan.ok || !plan.data || !plan.data.ok) {
      _state.phase = await settlePhase(PHASE_IDLE);
      if (cancelled()) return { ok: false, cancelled: true };
      _state.error = plan.status === 413
        ? t('upl.errPlanTooBig', 'La liste des fichiers de « {folder} » dépasse la taille de requête acceptée par le serveur (post_max_size).', { folder: d.folder })
        : plan.status === 0
          ? t('upl.errPlanNetwork', 'Le serveur ne répond pas. Vérifiez la connexion puis reglissez le dossier.')
          : t('upl.errPlan', 'Le serveur a refusé le plan d\'import.');
      emit();
      return { ok: false };
    }
    _state.chunkSize = cappedChunkSize(plan.data.chunkSize || _state.chunkSize);
    planned.push(...(plan.data.datasets || []));
  }

  // Merge the server's verdict with the local File handles.
  const jobs = [];

  planned.forEach((pd, dsIndex) => {
    const local = datasets.find((d) => d.type === pd.type && d.folder === pd.folder);
    if (pd.error === 'insufficient_disk') {
      // Refused before a byte was sent: the server's volume cannot hold this drop.
      _state.error = insufficientDiskMessage(pd.neededBytes, pd.freeBytes);
      _state.rejected.push({ path: `${pd.type}/${pd.folder}`, reason: pd.error });
      return;
    }
    if (!local || pd.error) {
      _state.rejected.push({ path: `${pd.type}/${pd.folder}`, reason: pd.error || 'unknown' });
      return;
    }
    const fileByPath = new Map(local.files.map((f) => [f.path, f.file]));
    const entry = {
      key: pd.key, type: pd.type, folder: pd.folder, name: local.name,
      state: pd.state, published: pd.published, metaLocked: pd.metaLocked,
      totalBytes: pd.totalBytes, receivedBytes: pd.receivedBytes,
      fileCount: pd.files.length, doneCount: 0, error: null,
      rejected: pd.rejected || [],
    };
    (pd.rejected || []).forEach((r) => _state.rejected.push({ path: `${pd.folder}/${r.path}`, reason: r.reason }));

    // Skipping an already-published dataset is the point of the resume contract:
    // a re-drop after a partial failure must not re-send gigabytes that went live.
    if (pd.published && !options.overwritePublished) {
      entry.state = 'published';
      entry.receivedBytes = entry.totalBytes;
      upsertDataset(entry);
      return;
    }

    pd.files.forEach((pf, fileIndex) => {
      if (pf.done || pf.skip) { entry.doneCount++; return; }
      const file = fileByPath.get(pf.path);
      if (!file) { entry.error = 'missing_local_file'; return; }
      jobs.push({
        ds: pd.key, path: pf.path, file, size: pf.size,
        chunkSize: pf.chunkSize || _state.chunkSize,
        missing: pf.missing, tier: pf.tier ?? 9,
        // The server's file-table id: lets a chunk be checked without the journal.
        fileId: Number.isInteger(pf.fileId) ? pf.fileId : null,
        order: dsIndex * 100000 + fileIndex,
      });
    });
    upsertDataset(entry);
  });

  recomputeTotals();
  _speed.reset(_state.sentBytes);

  const unread = (entries && entries.skipped) || 0;
  if (unread > 0) {
    _state.rejected.push({ path: String(unread), reason: 'unreadable' });
  }

  if (!jobs.length) {
    _state.phase = await settlePhase(PHASE_DONE);
    if (cancelled()) return { ok: false, cancelled: true };
    await refreshStaged();
    if (cancelled()) return { ok: false, cancelled: true };
    emit();
    return { ok: true, nothingToDo: true };
  }

  // A pause issued during the scan must survive the enqueue.
  const pausedNow = _pauseRequested;
  _pauseRequested = false;
  _state.phase = pausedNow ? PHASE_PAUSED : PHASE_UPLOADING;
  _state.network = 'online';
  if (unread > 0) {
    _state.error = t('upl.errUnreadable', '{n} élément(s) du dossier n\'ont pas pu être lus et seront absents de l\'import.', { n: unread });
  }
  emit();
  _idleDuringRun = false;
  ensureWorker();
  _worker.postMessage({ type: 'enqueue', jobs, paused: pausedNow });
  _workerActive = true;
  // The worker is still paused from before the drop: without this the panel would
  // read "uploading" while nothing moves.
  if (wasPaused && !pausedNow) _worker.postMessage({ type: 'resume' });
  _speed.reset(_state.sentBytes);
  return { ok: true, jobs: jobs.length };
}

/** Re-plan the last drop: only the chunks of the files that failed are sent again. */
export async function retryFailed() {
  if (!_lastEntries || isBusy() || pausePending()) return { ok: false };
  return startImport(_lastEntries, { retry: true });
}

// ── Worker plumbing ────────────────────────────────────────────────────────────

// The worker is fetched by URL, not through an HTML <script> tag, so the release
// build's ?v= asset stamper never sees it — and .htaccess caches js/ for a week.
// Carrying this module's OWN stamp across (the stamper does rewrite admin ESM
// specifiers, so import.meta.url ends in ?v=<version> in a release) means a new
// version can never be served the previous version's cached worker.
const WORKER_URL = (() => {
  try { return `js/workers/upload-worker.js${new URL(import.meta.url).search}`; }
  catch (_) { return 'js/workers/upload-worker.js'; }
})();

// The endpoint handed to the worker MUST be absolute. A relative URL inside a
// Worker resolves against the WORKER SCRIPT's location, not the document — so
// 'api/upload.php' would become '/js/workers/api/upload.php' and every chunk
// would 404. Resolving against document.baseURI here also keeps a subdirectory
// install (https://host/lumen/) correct.
const ENDPOINT_URL = (() => {
  try { return new URL(API_UPLOAD, document.baseURI).href; }
  catch (_) { return `${location.origin}/${API_UPLOAD}`; }
})();

function workerConfig() {
  return { type: 'config', endpoint: ENDPOINT_URL, csrf: getCsrf(), parallel: _state.parallel };
}

// A sign-in in this tab (or a renewal after another tab's) replaces the token.
onCsrfChange(() => { if (_worker) _worker.postMessage(workerConfig()); });

function ensureWorker() {
  if (_worker) {
    _worker.postMessage(workerConfig());
    return _worker;
  }
  _worker = new Worker(WORKER_URL);
  _worker.onmessage = onWorkerMessage;
  _worker.onerror = (e) => {
    // Drop the reference: a worker that failed to load or died is unusable, and
    // keeping it meant ensureWorker() handed the same dead instance to every
    // later attempt — the operator could not recover without reloading the page.
    // Nulling it makes the next drop spawn a fresh one.
    try { _worker?.terminate(); } catch (_) { /* already gone */ }
    _worker = null;
    _workerActive = false;
    console.error('[import] transfer worker failed:', e && (e.message || e), e && e.filename ? `${e.filename}:${e.lineno}` : '');
    _state.error = t('upl.errWorker', 'Le moteur de transfert n\'a pas pu démarrer. Reglissez le dossier pour réessayer.');
    _state.phase = PHASE_IDLE;
    emit();
  };
  _worker.postMessage(workerConfig());
  return _worker;
}

async function onWorkerMessage(e) {
  const msg = e.data || {};
  switch (msg.type) {
    case 'progress':
      // msg.perDataset holds DELTAS since the last flush, never running totals.
      _state.network = 'online';
      Object.entries(msg.perDataset || {}).forEach(([key, bytes]) => {
        const ds = _state.datasets.find((d) => d.key === key);
        if (ds) ds.receivedBytes = Math.min(ds.totalBytes, ds.receivedBytes + bytes);
      });
      recomputeTotals();
      _speed.sample(_state.sentBytes, msg.at);
      _state.speed = _speed.value();
      _state.etaS = _speed.eta(_state.totalBytes - _state.sentBytes);
      emit();
      break;

    case 'file-done': {
      const ds = _state.datasets.find((d) => d.key === msg.ds);
      if (ds) {
        ds.doneCount++;
        if (msg.state) ds.state = msg.state;
        // The moment the coarse LOD lands the dataset becomes openable; tell the
        // views immediately so the operator can start editing without waiting.
        emit();
      }
      break;
    }

    case 'file-error': {
      const ds = _state.datasets.find((d) => d.key === msg.ds);
      if (ds) ds.error = msg.reason;
      if (!_state.failed.some((f) => f.ds === msg.ds && f.path === msg.path)) {
        _state.failed.push({ ds: msg.ds, path: msg.path, reason: msg.reason });
      }
      _state.error = t('upl.errFile', 'Échec sur {path} ({reason}).', { path: msg.path, reason: msg.reason });
      emit();
      break;
    }

    case 'network':
      _state.network = msg.online ? 'online' : 'offline';
      if (!msg.online) { _state.speed = 0; _state.etaS = null; }
      else _speed.reset(_state.sentBytes);
      emit();
      break;

    case 'chunk-too-large':
      // The host (or a proxy before it) refused a chunk of `bytes`. Every later plan
      // asks for at most the ceiling, and the server re-expresses an unfinished
      // file planned larger at that size, keeping every byte already stored. Several
      // refusals of one size lower it once, not once each. The host's own limit is
      // believed only when it is below what was refused: a proxy in front of a PHP
      // host refuses bodies PHP would have taken.
      {
        const refused = msg.bytes || _state.chunkSize;
        _state.chunkSize = lowerChunkCeiling(msg.maxChunkSize && msg.maxChunkSize < refused
          ? msg.maxChunkSize : refused / 2);
      }
      _state.error = t('upl.errChunkSize', 'Taille de bloc réduite à {n} — relancez le dossier pour reprendre.',
                       { n: formatBytes(_state.chunkSize) });
      emit();
      break;

    case 'csrf-stale': {
      // A chunk was refused for its CSRF token: the session was signed in again
      // (here or in another tab) since the worker got its copy. The worker holds
      // its requests until it hears back; the same token again ends the transfer.
      // Only a signed-out answer proves the session is gone; a failed refresh is
      // a blip of the link and is retried before the worker is told.
      const epoch = _csrfEpoch;
      const askedOf = _worker;
      const live = () => epoch === _csrfEpoch && _worker === askedOf && !!_worker;
      let outcome = await refreshCsrf();
      for (const waitMs of [1000, 2000, 4000, 8000, 15000]) {
        if (outcome !== 'failed' || !live()) break;
        await new Promise((r) => setTimeout(r, waitMs));
        if (!live()) break;
        outcome = await refreshCsrf();
      }
      if (live()) {
        _worker.postMessage(outcome === 'failed'
          ? { type: 'csrf', csrf: getCsrf(), failed: true }
          : { type: 'csrf', csrf: getCsrf() });
      }
      break;
    }

    case 'fatal':
      _workerActive = false;
      _idleDuringRun = false;
      _state.error = msg.reason === 'unauthorized'
        ? t('upl.errAuth', 'Session expirée — reconnectez-vous puis reglissez le dossier.')
        : msg.reason === 'network'
          ? t('upl.errPlanNetwork', 'Le serveur ne répond pas. Vérifiez la connexion puis reglissez le dossier.')
        : msg.reason === 'insecure_context'
          ? t('upl.errInsecure', 'Les imports exigent une connexion sécurisée (HTTPS, ou localhost) : ce navigateur ne peut pas calculer les empreintes de contrôle en HTTP simple.')
          : msg.reason === 'insufficient_disk'
            ? insufficientDiskMessage(msg.neededBytes, msg.freeBytes)
            : msg.reason;
      _state.phase = PHASE_IDLE;
      // The worker stops waiting for the link when it gives up (a probe answering
      // 401 ends the outage without an 'online' message): no stale offline banner.
      _state.network = 'online';
      emit();
      break;

    case 'idle':
      _workerActive = false;
      if (_state.phase === PHASE_SCANNING || _state.phase === PHASE_PLANNING) _idleDuringRun = true;
      if (_state.phase === PHASE_UPLOADING) {
        _state.phase = PHASE_DONE;
        _state.speed = 0;
        _state.etaS = null;
        // "Done" must not read as "all sent": name the files that did not make it.
        if (_state.failed.length) {
          _state.error = t('upl.errSomeFailed', '{n} fichier(s) n\'ont pas pu être envoyés. Relancez-les avec « Réessayer » ou reglissez le dossier.', { n: _state.failed.length });
        }
        await refreshStaged();
        emit();
      }
      break;

    default:
      break;
  }
}

// ── Controls ───────────────────────────────────────────────────────────────────

export function pause() {
  if (_state.phase === PHASE_SCANNING || _state.phase === PHASE_PLANNING) {
    _pauseRequested = true;
    if (_worker) _worker.postMessage({ type: 'pause' });
    emit();
    return;
  }
  if (!_worker || _state.phase !== PHASE_UPLOADING) return;
  _worker.postMessage({ type: 'pause' });
  _state.phase = PHASE_PAUSED;
  _state.speed = 0;
  _state.etaS = null;
  emit();
}

export function resume() {
  if (pausePending()) {
    _pauseRequested = false;
    if (_worker) _worker.postMessage({ type: 'resume' });
    emit();
    return;
  }
  if (!_worker || _state.phase !== PHASE_PAUSED) return;
  // The session may have been signed in again while paused (logout overlay, an
  // expired session): the worker must not resume with the token of the old one.
  _worker.postMessage(workerConfig());
  _worker.postMessage({ type: 'resume' });
  _state.phase = PHASE_UPLOADING;
  // A transient failure banner from before the pause would otherwise stay red
  // for the rest of the transfer, long after the retry succeeded.
  _state.error = null;
  _speed.reset(_state.sentBytes);
  emit();
}

export function cancelAll() {
  _runGen++;
  _csrfEpoch++;
  _pauseRequested = false;
  _discardedKeys.clear();
  if (_worker) _worker.postMessage({ type: 'abort' });
  _workerActive = false;
  _idleDuringRun = false;
  _state.phase = PHASE_IDLE;
  _state.failed = [];
  _state.network = 'online';
  _lastEntries = null;
  _state.datasets = [];
  recomputeTotals();
  _state.speed = 0;
  _state.etaS = null;
  emit();
}

/** Stop sending a dataset and delete what has already been staged for it. */
export async function discard(key) {
  if (_worker) _worker.postMessage({ type: 'drop', ds: key });
  const r = await apiFetchStatus(`${API_UPLOAD}?action=discard&ds=${encodeURIComponent(key)}`,
    { method: 'POST', body: '{}' });
  _discardedKeys.add(key);
  _state.datasets = _state.datasets.filter((d) => d.key !== key);
  _state.failed = _state.failed.filter((f) => f.ds !== key);
  recomputeTotals();
  await refreshStaged();
  emit();
  return r.ok;
}

export async function validate(key) {
  return apiFetch(`${API_UPLOAD}?action=validate&ds=${encodeURIComponent(key)}`);
}

/** Move a validated staged dataset into DATA_WEB. Published hidden by default. */
export async function publish(key, { overwrite = false, hidden = true } = {}) {
  const r = await apiFetchStatus(`${API_UPLOAD}?action=publish&ds=${encodeURIComponent(key)}`,
    { method: 'POST', body: JSON.stringify({ overwrite, hidden }) });
  if (r.ok && r.data?.ok) {
    const ds = _state.datasets.find((d) => d.key === key);
    if (ds) ds.state = 'published';
  }
  await refreshStaged();
  emit();
  return r;
}

export async function refreshStaged() {
  const data = await apiFetch(`${API_UPLOAD}?action=list`);
  // A failed refresh (network blip, 429, expired session) keeps the last good list:
  // replacing it with [] made every staged dataset vanish from the console.
  if (data && Array.isArray(data.datasets)) _state.staged = data.datasets;
  // Fold the server's view back into any live entry so a dataset that finished
  // while the tab was elsewhere shows the right state.
  _state.staged.forEach((s) => {
    const ds = _state.datasets.find((d) => d.key === s.key);
    if (ds && ds.state !== 'published') ds.state = s.state;
  });
  emit();
  return _state.staged;
}

// ── Speed / ETA ────────────────────────────────────────────────────────────────
// Exponentially-weighted average over the last samples. A raw instantaneous rate
// swings wildly between an 8 MiB pack and a 3 KB manifest, and a cumulative
// average never reacts to a link that just slowed down; the EWMA reads steady
// while still tracking a real change within a few seconds.

const _speed = (() => {
  let lastBytes = 0, lastAt = 0, ewma = 0;
  const ALPHA = 0.25;
  return {
    reset(bytes) { lastBytes = bytes; lastAt = Date.now(); ewma = 0; },
    sample(bytes, at) {
      const now = at || Date.now();
      const dt = (now - lastAt) / 1000;
      if (dt <= 0.05) return;
      const rate = (bytes - lastBytes) / dt;
      ewma = ewma ? (ALPHA * rate + (1 - ALPHA) * ewma) : rate;
      lastBytes = bytes;
      lastAt = now;
    },
    value() { return Math.max(0, ewma); },
    eta(remaining) {
      if (ewma <= 0 || remaining <= 0) return null;
      return Math.round(remaining / ewma);
    },
  };
})();

// ── Formatting (shared by both views) ──────────────────────────────────────────

export function formatBytes(n) {
  return fmtBytes(n);
}

export function formatSpeed(bytesPerS) {
  if (!bytesPerS) return '—';
  return `${formatBytes(bytesPerS)}/s`;
}

export function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60), rs = s % 60;
  if (m < 60) return `${m} min ${String(rs).padStart(2, '0')} s`;
  const h = Math.floor(m / 60), rm = m % 60;
  if (h < 24) return `${h} h ${String(rm).padStart(2, '0')} min`;
  return `${Math.floor(h / 24)} j ${h % 24} h`;
}
