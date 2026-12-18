/**
 * Admin SPA — Data updates: the progressive scan
 * ==============================================
 * What the tab does when it opens: name every published dataset (`scan_list`, nothing is
 * opened), then read their status rows a few at a time (`scan_rows`) while the page shows how
 * far it is, the dataset being read, and the lists filling up.
 *
 * Pure: no DOM, no network of its own (the caller passes the API and the clock), so the whole
 * state machine is tested under Node (tests/js/test_dupd_scan.mjs).
 *
 * Request budget. A scan is a loop of requests, and the host bans an address that floods it
 * (web 1.59.1, 1.87.1). So the batch is adaptive: it starts at one dataset and grows, at most
 * doubling per answer, as long as one request is expected to stay around SCAN_TARGET_MS (a warm
 * cache: 34 datasets in about six requests; a remote host with 200 ms of latency: the round trip
 * is shared by a whole batch). When a dataset costs about a second or more the batch stays at one
 * (a cold cache: each request is seconds apart anyway, and the name shown is exactly the dataset
 * being read). The time that counts is the network leg alone: the caller's governor may make a
 * request wait for its turn, and that wait says nothing about the host (`r.ms`, else the clock).
 */

'use strict';

/** The servers read at most this many rows per request (dataset_migrations.SCAN_ROWS_MAX). */
export const SCAN_BATCH_MAX = 16;
/** One request is meant to take about this long: the batch grows while the expected time stays under it. */
export const SCAN_TARGET_MS = 1200;
/** An answer slower than this sends the next batch back to one dataset. */
export const SCAN_SLOW_MS = 1500;
/** Attempts after the first one, for a request that failed in a way another try can mend. */
export const SCAN_RETRIES = 2;
/** This many datasets in a row that cannot be read (a 429, a 5xx): the host is struggling, stop. */
export const SCAN_GIVE_UP_AFTER = 2;
/** A request that has not answered after this long is given up (the caller passes it to its fetch). */
export const SCAN_TIMEOUT_MS = 30000;

/**
 * The size of the next batch. `size` datasets were asked, `rows` came back in `ms`: the cost of one
 * dataset is ms / rows, and the next batch is as many as fit in SCAN_TARGET_MS, at most twice the
 * last one, at most `cap`. An answer over SCAN_SLOW_MS goes back to one dataset.
 */
export function nextBatchSize(size, ms, rows = size, cap = SCAN_BATCH_MAX) {
  const top = Math.max(1, Math.min(SCAN_BATCH_MAX, Math.floor(cap) || SCAN_BATCH_MAX));
  if (!(ms >= 0) || !(rows >= 1) || ms > SCAN_SLOW_MS) return 1;
  const fit = Math.floor(SCAN_TARGET_MS / Math.max(1, ms / rows));
  return Math.max(1, Math.min(top, Math.max(1, size) * 2, fit));
}

/** A server that predates the scan answers its unknown-action error: the caller falls back to `status`. */
export function isUnknownAction(r) {
  if (!r || r.ok) return false;
  if (r.status === 404 || r.status === 405) return true;
  const code = String(r.data && r.data.error || '');
  return r.status === 400 && /unknown[_ ]action/i.test(code);
}

function retriable(r) {
  return !r.ok && (r.status === 0 || r.status === 429 || r.status >= 500);
}

/** Seconds left, from what has been read since `elapsedMs` ago; null while there is too little to tell. */
export function scanEta(done, total, elapsedMs) {
  if (!(done >= 2) || !(total > done) || !(elapsedMs >= 1500)) return null;
  return ((elapsedMs / done) * (total - done)) / 1000;
}

/** `row` into `list` (an array of rows kept in scan order); a row of the same id is replaced. */
export function placeRow(list, order, row) {
  const i = list.findIndex((d) => d.id === row.id);
  if (i >= 0) { list[i] = row; return list; }
  const rank = order.has(row.id) ? order.get(row.id) : Infinity;
  let at = list.length;
  for (let k = 0; k < list.length; k++) {
    const r = order.has(list[k].id) ? order.get(list[k].id) : Infinity;
    if (r > rank) { at = k; break; }
  }
  list.splice(at, 0, row);
  return list;
}

/** The rows of `list` whose dataset the scan listed, in scan order (what a rescan keeps of the previous one). */
export function keepListed(list, order) {
  return list.filter((d) => order.has(d.id)).sort((a, b) => order.get(a.id) - order.get(b.id));
}

/**
 * The scan. Callbacks (all optional) get a `stats` object `{ done, total }`:
 *   onList(data, items, stats)        the listing arrived (registry, latest format, capability)
 *   onScanning(batch, stats)          a request for these datasets ({id, type, folder}) is about to leave
 *   onRow(row, item, stats)           a dataset's row
 *   onGone(item, stats)               the dataset disappeared since it was listed
 *   onFail(item, why, stats)          the dataset could not be read: why = { status, code }
 * `shouldStop()` is polled between requests. Resolves to
 *   { state: 'done' | 'aborted' | 'legacy' | 'error', total, done, failed: [{ item, status, code }], status?, code? }
 * `legacy`: the server does not know the scan actions (older code): the caller reads `status` instead.
 * `error`: the listing failed, the session ended, or the host stopped answering (`status` 0 / 401…).
 * A host that does not answer at all (status 0) ends the scan once the retries of one request are
 * spent: reading dataset after dataset would only wait out the same timeout again.
 */
export async function runScan(o) {
  const api = o.api;
  const now = o.now || (() => Date.now());
  const sleep = o.sleep || ((ms) => new Promise((res) => setTimeout(res, ms)));
  const stop = o.shouldStop || (() => false);
  const retries = Number.isFinite(o.retries) ? o.retries : SCAN_RETRIES;
  const cap = o.maxBatch || SCAN_BATCH_MAX;
  const call = (cb, ...args) => { if (typeof o[cb] === 'function') o[cb](...args); };

  const lr = await api.scanList();
  if (stop()) return { state: 'aborted', total: 0, done: 0, failed: [] };
  if (!lr.ok || !lr.data || !Array.isArray(lr.data.datasets)) {
    if (isUnknownAction(lr)) return { state: 'legacy', total: 0, done: 0, failed: [] };
    return { state: 'error', status: lr.status, code: lr.data && lr.data.error, total: 0, done: 0, failed: [] };
  }
  const items = lr.data.datasets.filter((d) => d && typeof d.id === 'string' && d.id);
  const stats = { done: 0, total: items.length };
  call('onList', lr.data, items, stats);

  const byId = new Map(items.map((d) => [d.id, d]));
  const queue = items.slice();
  const failed = [];
  let size = 1;
  let unreadable = 0;   // datasets in a row whose request failed past every retry

  const finish = (state, extra) => ({ state, total: stats.total, done: stats.done, failed, ...(extra || {}) });

  while (queue.length) {
    if (stop()) return finish('aborted');
    const batch = queue.splice(0, size);
    call('onScanning', batch, stats);
    const t0 = now();
    let r = null;
    for (let attempt = 0; ; attempt++) {
      r = await api.scanRows(batch.map((d) => d.id));
      if (stop()) return finish('aborted');
      if (r.ok || !retriable(r) || attempt >= retries) break;
      await sleep(700 * (attempt + 1));
      if (stop()) return finish('aborted');
    }

    if (r.ok && r.data && Array.isArray(r.data.rows)) {
      unreadable = 0;
      const answered = new Set();
      for (const row of r.data.rows) {
        if (!row || typeof row.id !== 'string' || !byId.has(row.id) || answered.has(row.id)) continue;
        answered.add(row.id);
        stats.done++;
        if (row.gone) call('onGone', byId.get(row.id), stats);
        else call('onRow', row, byId.get(row.id), stats);
      }
      // What the server handed back (its time budget ran out) or did not answer goes to the front again.
      const left = batch.filter((d) => !answered.has(d.id));
      if (left.length) {
        if (!answered.size) {
          // An answer that read nothing would loop for ever: those datasets count as unreadable.
          for (const d of left) { stats.done++; failed.push({ item: d, status: r.status, code: 'no_answer' }); call('onFail', d, { status: r.status, code: 'no_answer' }, stats); }
        } else {
          queue.unshift(...left);
        }
      }
      // The time of the network leg alone: the governor's wait for a turn is not the host's speed.
      const ms = Number.isFinite(r.ms) ? r.ms : now() - t0;
      size = left.length && answered.size ? 1 : nextBatchSize(size, ms, answered.size || batch.length, cap);
      continue;
    }

    if (r.status === 401 || r.status === 403) return finish('error', { status: r.status, code: r.data && r.data.error });
    // No answer at all, after the retries: the host (or the link) is down. Splitting the batch would
    // only wait out the same timeouts again, dataset by dataset.
    if (r.status === 0) return finish('error', { status: 0, code: null });

    if (batch.length > 1) {
      // One of them may be the culprit: read them one at a time so only it is lost.
      queue.unshift(...batch);
      size = 1;
      continue;
    }
    const d = batch[0];
    const why = { status: r.status, code: (r.data && r.data.error) || null };
    stats.done++;
    failed.push({ item: d, ...why });
    call('onFail', d, why, stats);
    // A refusal about this one dataset (a 4xx) is its own business; a host failing on dataset after
    // dataset (a 429, a 5xx) is not: stop instead of timing out on every one.
    unreadable = retriable(r) ? unreadable + 1 : 0;
    if (unreadable >= SCAN_GIVE_UP_AFTER) return finish('error', { status: r.status, code: why.code });
    size = 1;
  }
  return finish('done');
}
