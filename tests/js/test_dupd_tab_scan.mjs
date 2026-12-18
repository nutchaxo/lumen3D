// The Data updates tab's scan lifecycle, driven through the REAL tab code (js/pages/admin/
// tab-dataset-updates.js, dupd-scan.js, migration-runner.js with its real NetGovernor and createApi,
// migration-tabs.js) with a stub shared.js, a fake DOM root and a scripted host: the HTTP layer
// (`apiFetchStatus`) is the only thing replaced. Asserts what the operator sees while a scan runs and
// when it ends early (web 1.100.0): real progress bar, the dataset being read, lists filling up,
// buttons waiting, a summary that never claims what was not read, datasets with a problem listed
// apart, folds that stay as the operator left them, no speed test beside a scan, Stop, the legacy
// fallback, a host that stops answering, a 401, and the request budget.
//
// Run: node tests/js/test_dupd_tab_scan.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

import { ROOT } from './harness.mjs';
const REPO = ROOT;
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'dupd-harness-'));
const EN = JSON.parse(fs.readFileSync(path.join(REPO, 'lang/en.json'), 'utf8'));
const realST = setTimeout, realNow = Date.now.bind(Date), realErr = console.error;
const sleep = (ms) => new Promise((r) => realST(r, ms));
globalThis.__WORLDS = {};
// The page's globals the tab touches while it scans (probeBrowser builds a worker pool: the stub never answers).
globalThis.document = { baseURI: 'http://host/admin/' };
globalThis.Worker = class { postMessage() {} terminate() {} addEventListener() {} removeEventListener() {} set onmessage(f) {} set onerror(f) {} };
let CUR = null;
console.error = (...a) => { if (CUR) CUR.errors.push(a.map(String).join(' ')); };

// ── fake DOM ──
function extract(html, id) {
  const at = html.indexOf(`id="${id}"`);
  if (at < 0) return null;
  const start = html.lastIndexOf('<', at);
  const tag = /^<(\w+)/.exec(html.slice(start))[1];
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g');
  re.lastIndex = start;
  let depth = 0, m, innerFrom = -1;
  while ((m = re.exec(html))) {
    if (m[1] === '') { depth++; if (innerFrom < 0) innerFrom = re.lastIndex; } else { depth--; if (depth === 0) return html.slice(innerFrom, m.index); }
  }
  return html.slice(innerFrom);
}
class FakeNode { constructor(html) { this._html = html; } get innerHTML() { return this._html; } set innerHTML(v) { this._html = String(v); } }
class FakeRoot {
  constructor() { this.dataset = {}; this.handlers = {}; this._html = ''; this.kids = new Map(); this.fullPaints = 0; }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); this.kids = new Map(); this.fullPaints++; }
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
  querySelector(sel) {
    const m = /^#([\w-]+)$/.exec(sel);
    if (!m) return null;
    const html = extract(this._html, m[1]);
    if (html === null) return null;
    if (!this.kids.has(m[1])) this.kids.set(m[1], new FakeNode(html));
    return this.kids.get(m[1]);
  }
  querySelectorAll() { return []; }
  region(id) { const k = this.kids.get(id); return k ? k.innerHTML : (extract(this._html, id) || ''); }
  snapshot() {
    const head = this.region('dupd-head'), scan = this.region('dupd-scan'), datasets = this.region('dupd-datasets');
    return { head, scan, datasets, all: head + scan + datasets };
  }
  click(action) {
    const { head, scan, datasets } = this.snapshot();
    const html = head + scan + datasets;
    const m = new RegExp(`<button[^>]*data-dupd="${action}"[^>]*>`).exec(html);
    if (!m || /\sdisabled\b/.test(m[0])) return false;
    const btn = { dataset: { dupd: action }, disabled: false };
    for (const fn of this.handlers.click || []) fn({ target: { closest: () => btn } });
    return true;
  }
  buttonDisabled(action) { const m = new RegExp(`<button[^>]*data-dupd="${action}"[^>]*>`).exec(this.snapshot().head); return m ? /\sdisabled\b/.test(m[0]) : null; }
}
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// ── scripted host ──
const REG = [{ id: 'm002-planes', title: { en: 'Planes' }, description: { en: 'Planes' }, from: 1, to: 2, types: ['3d', 'live'] }];
const row = (i, kind = 'ok') => {
  const id = `3d/ds${String(i).padStart(2, '0')}`;
  const base = { id, type: '3d', folder: id.slice(3), name: `Embryo ${String(i).padStart(2, '0')}`, formatVersion: 2, pending: [], repair: false, trees: 1, job: null, jobs: [], estimate: { units: 0, bytes: 0 } };
  if (kind === 'todo') return { ...base, formatVersion: 1, pending: ['m002-planes'], estimate: { units: 10, bytes: 5e6, unitsTotal: 10, bytesTotal: 5e6, migrations: { 'm002-planes': { units: 10, bytes: 5e6, unitsTotal: 10, bytesTotal: 5e6 } } } };
  if (kind === 'problem') return { ...base, problem: 'bricks_v3_invalid', problemDetail: 'index.bin is damaged' };
  if (kind === 'failed') return { ...base, formatVersion: 1, problem: 'status_failed', problemDetail: 'RuntimeException: boom in /var/www/api/_migrations_lib.php:123' };
  return base;
};
const SERVER = { available: true, migrations: { 'm002-planes': { available: true } }, maxUnitBody: 33554432 };
function makeServer(rows, o = {}) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return async (action, params, n, W) => {
    if (o.latency) await sleep(o.latency);
    if (o.legacy && (action === 'scan_list' || action === 'scan_rows')) return { status: 400, data: { error: 'unknown_action' } };
    if (action === 'status') return { status: 200, data: { ok: true, latest: 2, migrations: REG, server: SERVER, datasets: rows.map((r) => ({ ...r })) } };
    if (action === 'scan_list') return { status: 200, data: { ok: true, latest: 2, migrations: REG, server: SERVER, datasets: rows.map(({ id, type, folder }) => ({ id, type, folder })) } };
    if (action === 'scan_rows') {
      const ids = String(params.datasets || '').split(',').filter(Boolean);
      if (W.onRows) await W.onRows(W.rowsCalls, ids);
      if (o.rowsFail && W.rowsCalls >= o.rowsFail.from) return { status: o.rowsFail.status, data: o.rowsFail.status ? { error: 'internal_error' } : null };
      return { status: 200, data: { ok: true, rows: ids.map((id) => (byId.has(id) ? { ...byId.get(id) } : { id, gone: true })), rest: [] } };
    }
    return { status: 400, data: { error: 'unknown_action' } };
  };
}

async function boot(name, server, o = {}) {
  const W = { name, calls: [], rowsCalls: 0, toasts: [], errors: [], missing: new Set(), storage: new Map(), root: new FakeRoot(), server, onRows: null };
  W.fetch = async (url) => {
    const u = new URL(url, 'http://host/');
    const action = u.searchParams.get('action'), params = Object.fromEntries(u.searchParams);
    W.calls.push({ at: Date.now(), action, ids: params.datasets ? params.datasets.split(',') : null });
    if (action === 'scan_rows') W.rowsCalls++;
    const r = await server(action, params, W.calls.length, W);
    return { ok: r.status >= 200 && r.status < 300, status: r.status, data: r.data, rev: null };
  };
  globalThis.__WORLDS[name] = W;
  const dir = path.join(WORK, name, 'admin');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['tab-dataset-updates.js', 'dupd-scan.js', 'migration-runner.js', 'migration-tabs.js']) fs.copyFileSync(path.join(REPO, 'js/pages/admin', f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, 'shared.js'), `
const W = globalThis.__WORLDS[${JSON.stringify(name)}];
const EN = ${JSON.stringify(EN)};
export const Utils = { datasetTypeLabel: (t) => ({ '3d': 'Volume', '2d': 'Photo', live: 'Live' }[t] || t), datasetUrl: (ds) => 'viewer.html?path=' + ds.id };
export const I18n = { getLanguage: () => 'en' };
export function t(key, def, params) {
  let v = key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), EN);
  if (typeof v !== 'string') { W.missing.add(key); v = def === undefined ? key : def; }
  return params ? String(v).replace(/\\{(\\w+)\\}/g, (m, k) => (k in params ? String(params[k]) : m)) : v;
}
export const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const apiFetchStatus = (url, init) => W.fetch(url, init);
export const getCsrf = () => 'csrf';
export const toast = (msg, type) => W.toasts.push({ msg, type });
export const el = (id) => (id === 'dataset-updates-root' ? W.root : null);
export const refreshIcons = () => {};
export const storageGet = (k) => (W.storage.has(k) ? W.storage.get(k) : null);
export const storageSet = (k, v) => { W.storage.set(k, v); return true; };
`);
  const mod = await import(pathToFileURL(path.join(dir, 'tab-dataset-updates.js')).href);
  CUR = W;
  return { W, Tab: mod.DatasetUpdatesTab };
}
async function waitFor(fn, ms = 20000, what = 'condition') {
  const t0 = realNow();
  while (realNow() - t0 < ms) { if (fn()) return; await sleep(25); }
  throw new Error('timeout waiting for ' + what);
}
const scanDone = (W) => /dupd-scan-done/.test(W.root.region('dupd-scan'));
const pct = (html) => { const m = /aria-valuenow="(\d+)"/.exec(html); return m ? Number(m[1]) : null; };
let failures = 0;
async function scenario(title, fn) {
  try { await fn(); console.log('PASS', title); }
  catch (e) { failures++; console.log('FAIL', title, '\n     ', String(e.message || e).split('\n').join('\n      ')); }
}
const KINDS = (n, f) => Array.from({ length: n }, (_, i) => row(i, f(i)));

// 1 ── the happy path: what the operator sees while it runs
await scenario('S1 progress bar, dataset name and lists fill live; buttons wait; final summary', async () => {
  const rows = KINDS(34, (i) => (i % 4 === 1 ? 'todo' : i === 7 ? 'problem' : 'ok'));
  const snaps = [];
  const server = makeServer(rows);
  const { W, Tab } = await boot('s1', server);
  W.onRows = async (n, ids) => { if (n !== 3) return; await sleep(280); snaps.push({ n, ids, ...W.root.snapshot() }); };
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W), 20000, 'scan end');
  const lists = W.calls.filter((c) => c.action === 'scan_list').length, rowsReq = W.rowsCalls, status = W.calls.filter((c) => c.action === 'status').length;
  assert.deepEqual([lists, status], [1, 0], 'one listing, no monolithic status read');
  assert.ok(rowsReq <= 12, `34 datasets in ${rowsReq} row requests`);
  assert.equal(W.missing.size, 0, 'every key the tab reads exists in lang/en.json: ' + [...W.missing]);
  const s3 = snaps.find((s) => s.n === 3);
  assert.ok(s3, 'a snapshot exists while the 3rd batch is being read');
  assert.match(text(s3.scan), /Now reading/, 'the scan card says what it is doing');
  assert.ok(s3.scan.includes(s3.ids[0].slice(3)), 'and names the dataset being read: ' + s3.ids[0]);
  assert.equal(pct(s3.scan), Math.round(100 * 3 / 34), 'the bar is exact: 3 of 34 read (1 + 2)');
  assert.match(text(s3.scan), /3 \/ 34/);
  assert.ok(/data-dupd="refresh"[^>]*disabled/.test(s3.head), 'Refresh is disabled during the scan');
  assert.ok(/data-dupd="update-all"[^>]*disabled/.test(s3.head), 'Update all is disabled during the scan');
  assert.ok(s3.datasets.includes('Embryo 01'), 'a dataset to update that was already read is listed (live addition)');
  assert.ok(!s3.datasets.includes('Embryo 33'), 'one not read yet is not');
  assert.ok(/data-dupd-fold="uptodate"[^>]* open/.test(s3.datasets), 'the up-to-date fold is open so arrivals can be watched');
  const monotone = snaps.map((s) => pct(s.scan)).filter((p) => p !== null);
  assert.deepEqual(monotone, [...monotone].sort((a, b) => a - b), 'the bar never goes back');
  const fin = W.root.snapshot();
  assert.match(text(fin.scan), /34 datasets read in/, 'final summary: ' + text(fin.scan));
  assert.ok(!/data-dupd="update-all"[^>]*disabled/.test(fin.head), 'Update all is back once the scan ended');
  assert.match(text(fin.head), /Update all \(9\)/);
  assert.equal(W.toasts.length, 0);
});

// 2 ── opening the tab again while it scans must not start a second scan; a rescan keeps the rows
await scenario('S2 re-activation mid-scan joins the running scan; a later one keeps the rows on screen', async () => {
  const rows = KINDS(12, (i) => (i % 3 === 0 ? 'todo' : 'ok'));
  const { W, Tab } = await boot('s2', makeServer(rows, { latency: 30 }));
  Tab.mount(); Tab.activate();
  await waitFor(() => W.rowsCalls >= 1, 5000, 'first rows request');
  Tab.activate(); Tab.activate();
  await waitFor(() => scanDone(W), 20000, 'scan end');
  assert.equal(W.calls.filter((c) => c.action === 'scan_list').length, 1, 'one listing for three activations');
  const snaps = [];
  W.onRows = async (n) => { await sleep(280); snaps.push(W.root.snapshot()); };
  W.rowsCalls = 0;
  Tab.activate();
  await waitFor(() => W.rowsCalls >= 2, 10000, 'rescan under way');
  await waitFor(() => snaps.length >= 1, 5000, 'snapshot');
  const d = snaps[0].datasets;
  assert.ok(d.includes('Embryo 00') && d.includes('Embryo 11'), 'a rescan keeps every row of the previous scan on screen');
  assert.ok(!/is-new/.test(d), 'no row fades in again');
  await waitFor(() => scanDone(W) && /dupd-scan-done/.test(W.root.region('dupd-scan')), 20000, 'rescan end');
});

// 3 ── a server without the scan actions
await scenario('S3 legacy server: falls back to one `status` read and shows everything', async () => {
  const rows = KINDS(6, (i) => (i < 2 ? 'todo' : 'ok'));
  const { W, Tab } = await boot('s3', makeServer(rows, { legacy: true }));
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W), 20000, 'scan end');
  assert.deepEqual(W.calls.map((c) => c.action), ['scan_list', 'status']);
  assert.ok(W.root.region('dupd-datasets').includes('Embryo 05') || W.root.snapshot().all.includes('Embryo 00'));
  assert.match(text(W.root.region('dupd-scan')), /6 datasets read in/);
});

// 4 ── the host stops answering after the listing: the scan ends at once, claiming nothing it did not read
await scenario('S4 no answer mid-scan: the screen must not claim it read everything, and gives up at once', async () => {
  const K = 300, t0 = realNow();
  const rows = KINDS(34, () => 'ok');
  const { W, Tab } = await boot('s4', makeServer(rows, { rowsFail: { from: 3, status: 0 } }));
  Date.now = () => t0 + (realNow() - t0) * K;
  globalThis.setTimeout = (fn, ms, ...a) => realST(fn, ms / K, ...a);
  try {
    Tab.mount(); Tab.activate();
    await waitFor(() => !/aria-busy="true"/.test(W.root.region('dupd-scan')) && W.rowsCalls >= 4 && W.toasts.length > 0, 20000, 'scan end');
    const fin = W.root.snapshot(), card = text(fin.scan), list = text(fin.datasets);
    assert.equal(W.rowsCalls, 5, 'two good requests, then one request and its two retries: no dataset-by-dataset timeouts');
    assert.match(card, /Scan stopped after 3 of 34 datasets/, card);
    assert.ok(!/datasets? read in/.test(card), 'no success line: ' + card);
    assert.ok(!/Every dataset is in the latest format/.test(list), 'no all-clear verdict beside a partial list');
    assert.ok(/data-dupd="update-all"[^>]*disabled/.test(fin.head), 'Update all waits for a scan that completed');
    assert.ok(!/data-dupd="refresh"[^>]*disabled/.test(fin.head), 'Refresh is back');
    assert.match(W.toasts[0].msg, /Could not read the update status/);
  } finally { Date.now = realNow; globalThis.setTimeout = realST; }
});

// 4b ── the host answers 503: bounded, no all-clear
await scenario('S4b 503 on every row request: the scan ends after two unreadable datasets', async () => {
  const K = 300, t0 = realNow();
  const { W, Tab } = await boot('s4b', makeServer(KINDS(34, () => 'ok'), { rowsFail: { from: 3, status: 503 } }));
  Date.now = () => t0 + (realNow() - t0) * K;
  globalThis.setTimeout = (fn, ms, ...a) => realST(fn, ms / K, ...a);
  try {
    Tab.mount(); Tab.activate();
    await waitFor(() => !/aria-busy="true"/.test(W.root.region('dupd-scan')) && W.rowsCalls >= 4 && W.toasts.length > 0, 20000, 'scan end');
    const card = text(W.root.region('dupd-scan'));
    assert.ok(W.rowsCalls <= 11, 'bounded: ' + W.rowsCalls + ' row requests');
    assert.match(card, /Scan stopped after \d+ of 34 datasets/, card);
    assert.match(card, /datasets could not be read \(ds\d\d, ds\d\d\)/, card);
  } finally { Date.now = realNow; globalThis.setTimeout = realST; }
});

// 5 ── a dataset the server could not read: no technical text in the DOM
await scenario('S5 a status_failed row shows a sentence, not the exception', async () => {
  const rows = [row(0, 'ok'), row(1, 'failed'), row(2, 'todo')];
  const { W, Tab } = await boot('s5', makeServer(rows));
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W), 20000, 'scan end');
  const all = text(W.root.snapshot().all);
  assert.ok(!/status_failed|RuntimeException|_migrations_lib/.test(all), 'DOM shows: ' + (/status_failed[^.]*/.exec(all) || [''])[0]);
});

// 6 ── no datasets / vanished datasets
await scenario('S6 empty install and a dataset removed between the listing and its read', async () => {
  const { W, Tab } = await boot('s6a', makeServer([]));
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W), 20000, 'scan end');
  assert.match(text(W.root.snapshot().datasets), /No published volume dataset/);
  const rows = KINDS(4, () => 'ok');
  const server = makeServer(rows);
  const gone = async (a, p, n, W2) => {
    const r = await server(a, p, n, W2);
    if (a === 'scan_rows') r.data.rows = r.data.rows.map((x) => (x.id === '3d/ds02' ? { id: x.id, gone: true } : x));
    return r;
  };
  const b = await boot('s6b', gone);
  b.Tab.mount(); b.Tab.activate();
  await waitFor(() => scanDone(b.W), 20000, 'scan end');
  const fin = b.W.root.snapshot();
  assert.ok(!fin.all.includes('Embryo 02'), 'the vanished dataset is not listed');
  assert.match(text(fin.scan), /3 datasets read in/);
});

// 7 ── request budget with the real governor: a big catalogue must not look like a flood
await scenario('S7 120 datasets, instant answers: request rate stays under the governor bound', async () => {
  const { W, Tab } = await boot('s7', makeServer(KINDS(120, () => 'ok')));
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W), 30000, 'scan end');
  const times = W.calls.map((c) => c.at);
  let worst = 0;
  for (const t of times) worst = Math.max(worst, times.filter((x) => x >= t && x < t + 1000).length);
  console.log(`      [info] ${W.calls.length} requests, worst second ${worst}; batch sizes ${W.calls.filter((c) => c.ids).map((c) => c.ids.length).join(',')}`);
  assert.ok(worst <= 10, 'governor bound (burst 4 + 4-6/s): ' + worst);
});

// 8 ── a host with an ordinary answer time (a remote PHP host: session start + auth + a few file reads)
await scenario('S8 answers of 200 ms (realistic latency): the batch must still grow', async () => {
  const N = 40;
  const { W, Tab } = await boot('s8', makeServer(KINDS(N, () => 'ok'), { latency: 200 }));
  const t0 = realNow();
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W), 60000, 'scan end');
  const secs = (realNow() - t0) / 1000;
  console.log(`      [info] batch sizes ${W.calls.filter((c) => c.ids).map((c) => c.ids.length).join(',')}`);
  console.log(`      [info] ${N} datasets: ${W.calls.length} requests (${W.rowsCalls} row requests), ${secs.toFixed(1)} s; the old monolithic status = 1 request`);
  assert.ok(W.rowsCalls <= 12, `${W.rowsCalls} row requests for ${N} datasets: one request per dataset`);
});

// 9 ── the session ends in the middle of the scan (a 401 is final: no retry, no sign-in loop)
await scenario('S9 401 mid-scan: the card must not report the unread datasets as read', async () => {
  const { W, Tab } = await boot('s9', makeServer(KINDS(20, () => 'ok'), { rowsFail: { from: 3, status: 401 } }));
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W) || /datasets? read in/.test(text(W.root.region('dupd-scan'))), 20000, 'scan end');
  const card = text(W.root.region('dupd-scan'));
  console.log(`      [info] ${W.rowsCalls} row requests; card: ${card}; toasts: ${W.toasts.map((x) => x.msg)}`);
  const read = Number((/(\d+) datasets? read in/.exec(card) || [])[1]);
  assert.ok(!(read > 3), `the card says ${read} datasets read, 3 were`);
});

// 10 ── folds keep the operator's choice across repaints (open, close, repaint: still closed)
await scenario('S10 a fold the operator opened and closed stays closed after a repaint; one opened stays open', async () => {
  const { W, Tab } = await boot('s10', makeServer(KINDS(4, () => 'ok')));
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W), 20000, 'scan end');
  const isOpen = () => /data-dupd-fold="log"[^>]* open/.test(W.root.snapshot().all + W.root.region('dupd-speed') + W.root.innerHTML);
  const toggle = (open) => { for (const fn of W.root.handlers.toggle || []) fn({ target: { dataset: { dupdFold: 'log' }, open } }); };
  assert.equal(/data-dupd-fold="log"[^>]* open/.test(W.root.innerHTML), false, 'closed by default');
  toggle(true); Tab.relabel();
  assert.equal(/data-dupd-fold="log"[^>]* open/.test(W.root.innerHTML), true, 'opened by the operator: open after a repaint');
  toggle(false); Tab.relabel();
  assert.equal(/data-dupd-fold="log"[^>]* open/.test(W.root.innerHTML), false, 'then closed: closed after a repaint (no second toggle lost)');
  toggle(true); toggle(false); toggle(true); Tab.relabel();
  assert.equal(/data-dupd-fold="log"[^>]* open/.test(W.root.innerHTML), true, 'an odd run of toggles ends where the operator left it');
});

// 11 ── no speed test beside a scan
await scenario('S11 the speed test waits for the scan', async () => {
  const snaps = [];
  const { W, Tab } = await boot('s11', makeServer(KINDS(10, () => 'ok'), { latency: 20 }));
  W.onRows = async (n) => { if (n === 2) snaps.push(W.root.region('dupd-speed')); };
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W), 20000, 'scan end');
  assert.ok(snaps.length, 'a snapshot was taken during the scan');
  assert.match(snaps[0], /data-dupd="speed"[^>]*disabled/, 'the button is disabled during the scan');
  assert.match(text(snaps[0]), /Available once the scan is done/);
  assert.ok(!/data-dupd="speed"[^>]*disabled/.test(W.root.region('dupd-speed')), 'and back once it ended');
});

// 12 ── Stop
await scenario('S12 Stop ends the scan where it is, without claiming the rest', async () => {
  const { W, Tab } = await boot('s12', makeServer(KINDS(30, () => 'ok'), { latency: 40 }));
  let pressed = false;
  W.onRows = async (n) => { if (n === 3 && !pressed) { pressed = W.root.click('scan-stop'); } };
  Tab.mount(); Tab.activate();
  await waitFor(() => /dupd-scan-done/.test(W.root.region('dupd-scan')), 20000, 'scan end');
  assert.ok(pressed, 'the Stop button was there to press');
  const card = text(W.root.region('dupd-scan'));
  assert.match(card, /Scan stopped after \d+ of 30 datasets/, card);
  assert.ok(W.rowsCalls <= 4, 'no request after Stop: ' + W.rowsCalls);
  assert.ok(!/data-dupd="refresh"[^>]*disabled/.test(W.root.snapshot().head), 'Refresh is back to read the rest');
});

// 13 ── datasets with a problem are listed apart, with a sentence
await scenario('S13 a dataset to check is listed with its reason, never among the up-to-date ones', async () => {
  const rows = [row(0, 'ok'), row(1, 'problem'), row(2, 'failed'), row(3, 'ok')];
  const { W, Tab } = await boot('s13', makeServer(rows));
  Tab.mount(); Tab.activate();
  await waitFor(() => scanDone(W), 20000, 'scan end');
  const fin = W.root.snapshot();
  const d = text(fin.datasets);
  assert.match(d, /To check \(2\)/, d);
  assert.match(d, /the brick files of the dataset are inconsistent \(index\.bin is damaged\)/, 'a damaged brick tree keeps its file-level detail');
  assert.match(d, /this dataset could not be read(?! \()/, 'a read failure is a sentence, no exception text');
  assert.ok(!/status_failed|RuntimeException|_migrations_lib|bricks_v3_invalid/.test(text(fin.all)), 'no code, no exception, no server path');
  assert.match(d, /Up to date \(2\)/, 'the fold counts only the datasets that are up to date');
  assert.ok(!/Every dataset is in the latest format/.test(d), 'no all-clear beside datasets to check');
  assert.match(text(fin.scan), /2 to check/);
});

console.error = realErr;
console.log(failures ? `\n${failures} scenario(s) FAILED` : '\nall scenarios passed');
fs.rmSync(WORK, { recursive: true, force: true });
process.exit(failures ? 1 : 0);
