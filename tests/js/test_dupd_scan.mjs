// The progressive scan of the Data updates tab (js/pages/admin/dupd-scan.js, web 1.100.0):
// every dataset named at once, then their rows a few at a time, with exact counts the page turns
// into a real progress bar, the name of the dataset being read, and lists that fill up.
//
// Pure engine, driven here with a fake API and a fake clock: batch size follows the speed of the
// answers (a request flood gets a host banning an address — web 1.59.1, 1.87.1), a dataset that
// cannot be read costs only itself, a host that stops answering ends the scan instead of timing
// out on every dataset, and a server that predates the scan is recognised so the tab can fall back.
// Also: the tab uses the engine, and every key it reads exists in the four languages.
//
// Run: node tests/js/test_dupd_scan.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

const S = await import(pathToFileURL(path.join(ROOT, 'js/pages/admin/dupd-scan.js')).href);
const { runScan, nextBatchSize, isUnknownAction, scanEta, placeRow, keepListed, SCAN_BATCH_MAX, SCAN_TARGET_MS } = S;

// ── nextBatchSize ──
{
  let size = 1;
  const seen = [size];
  for (let i = 0; i < 6; i++) { size = nextBatchSize(size, 20); seen.push(size); }
  assert.deepEqual(seen, [1, 2, 4, 8, 16, 16, 16], 'fast answers double the batch up to the servers\' cap');
  assert.equal(nextBatchSize(16, 2500), 1, 'a slow answer goes back to one dataset');
  assert.equal(nextBatchSize(4, NaN), 1);
  assert.equal(nextBatchSize(8, 10, 8, 4), 4, 'the cap is respected');
  assert.equal(nextBatchSize(8, 10, 8, 99), 16, 'and never above what a server reads');
  assert.equal(SCAN_BATCH_MAX, 16);
  // The batch is as many datasets as fit in about SCAN_TARGET_MS, so the cost of ONE dataset decides.
  assert.equal(SCAN_TARGET_MS, 1200);
  assert.equal(nextBatchSize(1, 200, 1), 2, 'a 200 ms round trip for one dataset: the trip is shared by a bigger batch, step by step');
  assert.equal(nextBatchSize(8, 400, 8), 16, '8 datasets in 400 ms: 50 ms each, room to double');
  assert.equal(nextBatchSize(1, 1000, 1), 1, 'a dataset that costs a second stays alone (a cold cache)');
  assert.equal(nextBatchSize(4, 1300, 4), 3, 'a batch that took longer than planned shrinks to what fits');
}

// ── A fake host ──
const ITEMS = (n) => Array.from({ length: n }, (_, i) => ({ id: `3d/ds${String(i).padStart(2, '0')}`, type: '3d', folder: `ds${String(i).padStart(2, '0')}` }));
const rowOf = (id) => ({ id, name: id.split('/')[1].toUpperCase(), pending: [], formatVersion: 6 });

function host(items, o = {}) {
  const clock = { t: 1000 };
  const calls = { list: 0, rows: [] };
  const api = {
    async scanList() {
      calls.list++;
      if (o.list) return o.list;
      return { ok: true, status: 200, data: { ok: true, latest: 6, migrations: [], server: {}, datasets: items } };
    },
    async scanRows(ids) {
      calls.rows.push(ids.slice());
      clock.t += (typeof o.latency === 'function' ? o.latency(ids) : o.latency ?? 10);
      if (o.rows) { const r = o.rows(ids, calls.rows.length); if (r) return r; }
      return { ok: true, status: 200, data: { ok: true, rows: ids.map(rowOf), rest: [] } };
    },
  };
  const slept = [];
  return { api, calls, slept, now: () => clock.t, sleep: async (ms) => { slept.push(ms); } };
}
function record() {
  const ev = { list: 0, batches: [], rows: [], gone: [], fail: [], stats: [] };
  return {
    ev,
    cbs: {
      onList: (_d, items, st) => { ev.list++; ev.stats.push({ ...st }); assert.equal(st.total, items.length); },
      onScanning: (b, st) => { ev.batches.push(b.map((d) => d.id)); ev.stats.push({ ...st }); },
      onRow: (r, _i, st) => { ev.rows.push(r.id); ev.stats.push({ ...st }); },
      onGone: (i, st) => { ev.gone.push(i.id); ev.stats.push({ ...st }); },
      onFail: (i, why, st) => { ev.fail.push({ id: i.id, ...why }); ev.stats.push({ ...st }); },
    },
  };
}

// ── The plain run: every dataset exactly once, in order, counts exact ──
{
  const items = ITEMS(34);
  const h = host(items);
  const { ev, cbs } = record();
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.equal(out.state, 'done');
  assert.deepEqual([out.done, out.total, out.failed.length], [34, 34, 0]);
  assert.equal(ev.list, 1);
  assert.deepEqual(ev.rows, items.map((d) => d.id), 'rows arrive in listing order');
  assert.deepEqual(ev.batches.map((b) => b.length), [1, 2, 4, 8, 16, 3], 'one request for the first dataset, then the batch doubles');
  assert.equal(h.calls.list, 1);
  assert.equal(h.calls.rows.length, 6, '34 datasets in six requests on a fast host');
  // The counter only moves forward and ends on the total.
  const done = ev.stats.map((s) => s.done);
  assert.deepEqual(done, [...done].sort((a, b) => a - b));
  assert.equal(done.at(-1), 34);
}

// ── A slow host (a cold cache): one dataset per request, so the name shown is the one being read ──
{
  const h = host(ITEMS(5), { latency: 2500 });
  const { ev, cbs } = record();
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.equal(out.state, 'done');
  assert.deepEqual(ev.batches.map((b) => b.length), [1, 1, 1, 1, 1]);
}

// ── The governor's wait is not the host's speed: the answer's own network time (`ms`) decides ──
{
  const items = ITEMS(40);
  const h = host(items, { latency: 5000 });           // the clock jumps 5 s per request: time spent queued behind a governor
  const rowsOf = h.api.scanRows;
  h.api.scanRows = async (ids) => { const r = await rowsOf(ids); r.ms = 40; return r; };
  const { ev, cbs } = record();
  await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.deepEqual(ev.batches.map((b) => b.length), [1, 2, 4, 8, 16, 9], 'sized from r.ms, not from the clock around a queued request');
}
// ... and a host with an ordinary round trip (200 ms) still gets its trip shared by a batch.
{
  const items = ITEMS(40);
  const h = host(items, { latency: 200 });
  const { ev, cbs } = record();
  await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.deepEqual(ev.batches.map((b) => b.length), [1, 2, 4, 8, 16, 9], '40 datasets in six requests at 200 ms per answer');
}

// ── An empty installation ──
{
  const h = host([]);
  const { ev, cbs } = record();
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.deepEqual([out.state, out.done, out.total, ev.list, h.calls.rows.length], ['done', 0, 0, 1, 0]);
}

// ── A server that stops early (its time budget): the unanswered ids come back and are read next ──
{
  const items = ITEMS(7);
  const h = host(items, {
    rows(ids, n) {
      if (n === 2 && ids.length > 1) return { ok: true, status: 200, data: { ok: true, rows: [rowOf(ids[0])], rest: ids.slice(1) } };
      return null;
    },
  });
  const { ev, cbs } = record();
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.equal(out.state, 'done');
  assert.deepEqual(ev.rows, items.map((d) => d.id), 'every id lands exactly once, in order');
  assert.equal(new Set(ev.rows).size, 7);
  assert.equal(ev.batches[2].length, 1, 'after a budget stop the batch is one dataset again');
}

// ── A dataset that vanished since the listing ──
{
  const items = ITEMS(4);
  const h = host(items, { rows: (ids) => ({ ok: true, status: 200, data: { rows: ids.map((id) => (id === items[1].id ? { id, gone: true } : rowOf(id))), rest: [] } }) });
  const { ev, cbs } = record();
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.deepEqual(ev.gone, [items[1].id]);
  assert.deepEqual(ev.rows, [items[0].id, items[2].id, items[3].id]);
  assert.deepEqual([out.state, out.done, out.failed.length], ['done', 4, 0], 'a gone dataset is done, not failed');
}

// ── An answer that reads nothing must not loop for ever ──
{
  const items = ITEMS(3);
  const h = host(items, { rows: () => ({ ok: true, status: 200, data: { rows: [], rest: [] } }) });
  const { ev, cbs } = record();
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.equal(out.state, 'done');
  assert.equal(out.failed.length, 3);
  assert.ok(ev.fail.every((f) => f.code === 'no_answer'));
  assert.equal(out.done, 3);
}
// ... and rows of datasets nobody asked for are ignored.
{
  const items = ITEMS(2);
  const h = host(items, { rows: (ids) => ({ ok: true, status: 200, data: { rows: [...ids.map(rowOf), rowOf('3d/stranger'), rowOf(ids[0])], rest: [] } }) });
  const { ev, cbs } = record();
  await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.deepEqual(ev.rows, items.map((d) => d.id));
}

// ── Retries: a link that drops twice is mended, with a growing pause ──
{
  const items = ITEMS(2);
  let drops = 0;
  const h = host(items, { rows: (ids) => (drops++ < 2 ? { ok: false, status: 0, data: null } : null) });
  const { ev, cbs } = record();
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.equal(out.state, 'done');
  assert.deepEqual(h.slept, [700, 1400]);
  assert.deepEqual(ev.fail, []);
  assert.deepEqual(ev.rows, items.map((d) => d.id));
}

// ── One bad dataset in a batch costs only itself ──
{
  const items = ITEMS(9);
  const bad = items[5].id;
  const h = host(items, { rows: (ids) => (ids.includes(bad) ? { ok: false, status: 500, data: { error: 'internal_error' } } : null) });
  const { ev, cbs } = record();
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, retries: 0, ...cbs });
  assert.equal(out.state, 'done');
  assert.deepEqual(ev.fail.map((f) => f.id), [bad]);
  assert.deepEqual(out.failed.map((f) => f.item.id), [bad]);
  assert.equal(ev.rows.length, 8);
  assert.equal(out.done, 9, 'the failed dataset counts as processed: the bar reaches the end');
  assert.equal(ev.fail[0].code, 'internal_error');
}

// ── A refusal about one dataset (4xx) is its own business; a host that stops answering ends the scan ──
{
  const items = ITEMS(8);
  const refused = ['3d/ds01', '3d/ds02', '3d/ds03'];
  const h = host(items, { rows: (ids) => (ids.some((i) => refused.includes(i)) ? { ok: false, status: 400, data: { error: 'bad_dataset' } } : null) });
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, retries: 0 });
  assert.equal(out.state, 'done', 'three 4xx in a row do not stop the scan');
  assert.deepEqual(out.failed.map((f) => f.item.id), refused);
  assert.equal(out.done, 8);

  const dead = host(items, { rows: () => ({ ok: false, status: 0, data: null }) });
  const out2 = await runScan({ api: dead.api, now: dead.now, sleep: dead.sleep });
  assert.equal(out2.state, 'error');
  assert.equal(out2.status, 0);
  assert.equal(dead.calls.rows.length, 3, 'a host that does not answer ends the scan after one request and its two retries, not dataset by dataset');
  assert.deepEqual([out2.done, out2.failed.length], [0, 0], 'nothing is claimed read');

  const sick = host(items, { rows: () => ({ ok: false, status: 503, data: null }) });
  const out3 = await runScan({ api: sick.api, now: sick.now, sleep: sick.sleep, retries: 1 });
  assert.equal(out3.state, 'error');
  assert.equal(out3.status, 503);
}

// ── A session that ended: no retry, no further request ──
{
  const items = ITEMS(6);
  const h = host(items, { rows: () => ({ ok: false, status: 401, data: { error: 'Not authenticated' } }) });
  const { ev, cbs } = record();
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, ...cbs });
  assert.equal(out.state, 'error');
  assert.equal(out.status, 401);
  assert.equal(h.calls.rows.length, 1);
  assert.deepEqual(h.slept, []);
  assert.deepEqual(ev.fail, []);
}

// ── The listing: an old server is recognised, any other failure is an error ──
{
  for (const list of [
    { ok: false, status: 400, data: { error: 'unknown_action' } },
    { ok: false, status: 400, data: { error: 'Unknown action' } },
    { ok: false, status: 404, data: null },
  ]) {
    const h = host([], { list });
    assert.equal((await runScan({ api: h.api, now: h.now, sleep: h.sleep })).state, 'legacy', JSON.stringify(list));
    assert.equal(h.calls.rows.length, 0);
  }
  for (const list of [
    { ok: false, status: 500, data: { error: 'internal_error' } },
    { ok: false, status: 0, data: null },
    { ok: false, status: 401, data: { error: 'Not authenticated' } },
    { ok: true, status: 200, data: { ok: true } },
  ]) {
    const h = host([], { list });
    const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep });
    assert.equal(out.state, 'error', JSON.stringify(list));
  }
  assert.equal(isUnknownAction({ ok: true, status: 200 }), false);
  assert.equal(isUnknownAction({ ok: false, status: 400, data: { error: 'bad_dataset' } }), false);
}

// ── Leaving: shouldStop is polled between requests ──
{
  const items = ITEMS(20);
  const h = host(items);
  let stop = false;
  const out = await runScan({ api: h.api, now: h.now, sleep: h.sleep, shouldStop: () => stop, onRow: () => { stop = true; } });
  assert.equal(out.state, 'aborted');
  assert.equal(h.calls.rows.length, 1);
}

// ── The helpers of the page ──
{
  assert.equal(scanEta(1, 10, 5000), null, 'too little read to tell');
  assert.equal(scanEta(5, 10, 1000), null, 'too soon to tell');
  assert.equal(scanEta(10, 10, 9000), null, 'done');
  assert.equal(scanEta(4, 10, 4000), 6);

  const order = new Map(['a', 'b', 'c', 'd'].map((id, i) => [id, i]));
  const list = [];
  for (const id of ['c', 'a', 'd', 'b']) placeRow(list, order, { id, v: 1 });
  assert.deepEqual(list.map((d) => d.id), ['a', 'b', 'c', 'd'], 'rows sit in listing order whatever the arrival order');
  placeRow(list, order, { id: 'b', v: 2 });
  assert.deepEqual(list.map((d) => d.v), [1, 2, 1, 1], 'a row read again replaces itself');
  placeRow(list, order, { id: 'zz', v: 9 });
  assert.equal(list.at(-1).id, 'zz', 'an unlisted id goes last rather than being lost');
  const kept = keepListed([{ id: 'd' }, { id: 'gone' }, { id: 'a' }], order);
  assert.deepEqual(kept.map((d) => d.id), ['a', 'd'], 'a rescan keeps the rows of datasets still listed, in order');
}

// ── The tab uses the engine, and its words exist in every language ──
{
  const tab = readFileSync(path.join(ROOT, 'js/pages/admin/tab-dataset-updates.js'), 'utf8');
  const runner = readFileSync(path.join(ROOT, 'js/pages/admin/migration-runner.js'), 'utf8');
  assert.match(tab, /from '\.\/dupd-scan\.js'/);
  assert.match(tab, /case 'refresh': scanAll\(\)/, 'Refresh runs the visible scan');
  assert.match(tab, /activate\(\) \{[^}]*scanAll\(\)/, 'opening the tab runs it');
  assert.match(runner, /scanList: \(\) => get\('scan_list'/);
  assert.match(runner, /timeoutMs: SCAN_TIMEOUT_MS/, 'a stalled request is given up');
  assert.match(runner, /scanRows: \(ids\) => get\('scan_rows'/);
  const keys = new Set([...tab.matchAll(/\bt\('dupd\.(scan[A-Za-z]*)'/g)].map((m) => m[1]));
  for (const k of ['scanTitle', 'scanNow', 'scanListing', 'scanDone', 'scanDoneOne', 'scanOkN', 'scanCheckN', 'scanMore', 'scanNoneYet', 'scanFailedN', 'scanFailedOne', 'scanAria']) {
    assert.ok(keys.has(k), `the tab reads dupd.${k}`);
  }
  for (const k of ['scanStop', 'scanStopped', 'checkListN', 'speedScanning', 'errNoManifest', 'errManifestInvalid', 'errBricksInvalid', 'errStatusFailed', 'errBadDataset', 'errProblem']) {
    assert.ok(new RegExp(`t\\('dupd\\.${k}'`).test(tab), `the tab reads dupd.${k}`);
    keys.add(k);
  }
  const en = JSON.parse(readFileSync(path.join(ROOT, 'lang/en.json'), 'utf8')).dupd;
  for (const code of ['en', 'fr', 'es', 'nl']) {
    const d = JSON.parse(readFileSync(path.join(ROOT, 'lang', code + '.json'), 'utf8')).dupd;
    for (const k of keys) {
      assert.equal(typeof d[k], 'string', `${code} dupd.${k}`);
      const want = [...en[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      const got = [...d[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      assert.deepEqual(got, want, `${code} dupd.${k} keeps the placeholders of English`);
    }
  }
}

console.log('dupd scan: OK');
