// The Data updates tab's background box and queue (web 1.101.0), driven through the REAL tab code
// (tab-dataset-updates.js, dupd-scan.js, migration-runner.js, migration-tabs.js) with a stub
// shared.js, a fake DOM root and a scripted host, as tests/js/test_dupd_tab_scan.mjs does:
// no runner came by → the box says the page must stay open and how to set up a scheduled task
// (the CLI command, the secret address made on request, shown once); a runner came by → the box
// says the page may be closed; the Python server's own thread → no setup at all; a dataset sent
// to the background leaves the page's executors (no Update, no Update all), shows its state and
// can be taken back; a failed one offers a retry; a server without the feature shows nothing.
//
// Run: node tests/js/test_dupd_background.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'dupd-bg-'));
const EN = JSON.parse(fs.readFileSync(path.join(ROOT, 'lang/en.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
globalThis.__WORLDS = {};
globalThis.document = { baseURI: 'http://host/admin/' };
globalThis.Worker = class { postMessage() {} terminate() {} addEventListener() {} removeEventListener() {} set onmessage(f) {} set onerror(f) {} };
const realErr = console.error;
const consoleErrors = [];
console.error = (...a) => consoleErrors.push(a.join(' '));

class FakeRoot {
  constructor() { this.dataset = {}; this.handlers = {}; this.html = ''; }
  get innerHTML() { return this.html; }
  set innerHTML(v) { this.html = String(v); }
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  click(action, id) {
    const re = new RegExp(`<button[^>]*data-dupd="${action}"[^>]*>`, 'g');
    const m = [...this.html.matchAll(re)].find((x) => !id || x[0].includes(`data-id="${id}"`));
    if (!m || /\sdisabled\b/.test(m[0])) return false;
    const btn = { dataset: { dupd: action, id, copy: (/data-copy="([^"]*)"/.exec(m[0]) || [])[1] }, disabled: false };
    for (const fn of this.handlers.click || []) fn({ target: { closest: () => btn } });
    return true;
  }
  /** The operator opens or closes a fold (the browser's `toggle`, captured at the root). */
  toggle(key, open) {
    for (const fn of this.handlers.toggle || []) fn({ target: { open, dataset: { dupdFold: key } } });
  }
}
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

const REG = [{ id: 'm002-planes', title: { en: 'Planes' }, description: { en: 'Planes' }, from: 1, to: 2, types: ['3d', 'live'] }];
const SERVER = { available: true, backend: 'php', migrations: { 'm002-planes': { available: true, reasons: [] } }, maxUnitBody: 33554432 };
const todo = (i) => ({ id: `3d/ds${i}`, type: '3d', folder: `ds${i}`, name: `Embryo ${i}`, formatVersion: 1, pending: ['m002-planes'], repair: false, trees: 1,
  job: null, jobs: [], estimate: { units: 10, bytes: 5e6, unitsTotal: 10, bytesTotal: 5e6 } });

function host(state) {
  return async (action, params, body) => {
    const bg = state.background === undefined ? undefined : JSON.parse(JSON.stringify(state.background));
    const head = { ok: true, latest: 2, migrations: REG, server: SERVER, ...(bg ? { background: bg } : {}) };
    if (action === 'status') return { status: 200, data: { ...head, datasets: state.rows.map((r) => ({ ...r })) } };
    if (action === 'scan_list') return { status: 200, data: { ...head, datasets: state.rows.map(({ id, type, folder }) => ({ id, type, folder })) } };
    if (action === 'scan_rows') {
      const ids = String(params.datasets || '').split(',').filter(Boolean);
      return { status: 200, data: { ok: true, rows: ids.map((id) => ({ ...state.rows.find((r) => r.id === id) })), rest: [] } };
    }
    if (action === 'bg_add') {
      state.background.queue.push({ dataset: body.dataset, keepPrevious: !!body.keepPrevious, addedAt: 'x', state: 'queued', updatedAt: 'x' });
      return { status: 200, data: { ok: true, queue: state.background.queue } };
    }
    if (action === 'bg_remove') {
      state.background.queue = state.background.queue.filter((e) => e.dataset !== body.dataset);
      return { status: 200, data: { ok: true, queue: state.background.queue } };
    }
    if (action === 'bg_token') { state.background.tokenSet = true; return { status: 200, data: { ok: true, token: 'f'.repeat(48) } }; }
    return { status: 400, data: { error: 'unknown_action' } };
  };
}

async function boot(name, state) {
  const W = { calls: [], toasts: [], missing: new Set(), storage: new Map(), root: new FakeRoot() };
  const server = host(state);
  W.fetch = async (url, init) => {
    const u = new URL(url, 'http://host/');
    const action = u.searchParams.get('action');
    const body = init && init.body ? JSON.parse(init.body) : {};
    W.calls.push({ action, body });
    const r = await server(action, Object.fromEntries(u.searchParams), body);
    return { ok: r.status >= 200 && r.status < 300, status: r.status, data: r.data, rev: null };
  };
  globalThis.__WORLDS[name] = W;
  const dir = path.join(WORK, name, 'admin');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['tab-dataset-updates.js', 'dupd-scan.js', 'migration-runner.js', 'migration-tabs.js']) fs.copyFileSync(path.join(ROOT, 'js/pages/admin', f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, 'shared.js'), `
const W = globalThis.__WORLDS[${JSON.stringify(name)}];
const EN = ${JSON.stringify(EN)};
export const Utils = { datasetTypeLabel: (t) => t, datasetUrl: (ds) => 'viewer.html?path=' + ds.id };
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
  mod.DatasetUpdatesTab.mount();
  mod.DatasetUpdatesTab.activate();
  await waitFor(() => /dupd-scan-done/.test(W.root.html), 'scan end');
  return W;
}
async function waitFor(fn, what) {
  for (let i = 0; i < 400; i++) { if (fn()) return; await sleep(25); }
  throw new Error('timeout: ' + what);
}
const inactive = () => ({ supported: true, runner: 'cron', active: false, aliveSeconds: 1200, lastRunAgo: null, lastRun: null, tokenSet: false,
  cliScript: '/home/lab/www/api/migrations-cron.php', queue: [] });

let failures = 0;
async function scenario(title, fn) {
  try { await fn(); console.log('PASS', title); } catch (e) { failures++; console.log('FAIL', title, '\n     ', String(e.stack || e)); }
}

await scenario('no runner yet: keep the page open, how to set one up, a dataset goes to the background', async () => {
  const state = { rows: [todo(1)], background: inactive() };
  const W = await boot('b1', state);
  const box = text(W.root.html);
  assert.match(box, /No background conversion yet/);
  assert.match(box, /keep this page open while a dataset converts/);
  assert.ok(W.root.html.includes('php &quot;/home/lab/www/api/migrations-cron.php&quot;'), 'the CLI command of the host\'s cron');
  assert.match(box, /Create the address/);
  assert.ok(/data-dupd="bg-add"[^>]*data-id="3d\/ds1"/.test(W.root.html), 'a dataset the server can convert offers the background');
  assert.ok(W.root.click('bg-add', '3d/ds1'));
  await waitFor(() => W.calls.some((c) => c.action === 'status'), 'reload after bg_add');
  await waitFor(() => /Waiting for the background/.test(text(W.root.html)), 'row in the background');
  const add = W.calls.find((c) => c.action === 'bg_add');
  assert.deepEqual(add.body, { dataset: '3d/ds1' });
  assert.ok(!/data-dupd="update"[^>]*data-id="3d\/ds1"/.test(W.root.html), 'no Update for a dataset in the background');
  assert.ok(/data-dupd="bg-remove"[^>]*data-id="3d\/ds1"/.test(W.root.html), 'it can be taken back');
  assert.match(text(W.root.html), /1 dataset\(s\) wait for the next scheduled run/);
  // Update all leaves it to the background: not counted, and the page plans nothing.
  assert.ok(/data-dupd="update-all"[^>]*disabled/.test(W.root.html), 'Update all has nothing of its own to do');
  W.root.click('update-all');
  await sleep(50);
  assert.ok(!W.calls.some((c) => c.action === 'plan'), 'Update all does not drive it');
  // Taken back: the page's executors again.
  assert.ok(W.root.click('bg-remove', '3d/ds1'));
  await waitFor(() => W.calls.some((c) => c.action === 'bg_remove'), 'bg_remove');
  await waitFor(() => !/Waiting for the background/.test(text(W.root.html)), 'row back');
  assert.equal(W.missing.size, 0, 'every key the tab reads exists in lang/en.json: ' + [...W.missing]);
});

await scenario('the secret address is shown once, with its warning', async () => {
  const state = { rows: [todo(1)], background: inactive() };
  const W = await boot('b2', state);
  assert.ok(W.root.click('bg-token'));
  await waitFor(() => W.root.html.includes('f'.repeat(48)), 'address shown');
  assert.ok(W.root.html.includes('http://host/admin/api/migrations-cron.php?token=' + 'f'.repeat(48)));
  assert.match(text(W.root.html), /it is shown only once/);
  assert.equal(W.missing.size, 0, [...W.missing].join(','));
});

await scenario('a runner came by: the page may be closed', async () => {
  const bg = { ...inactive(), active: true, lastRunAgo: 125, lastRun: { at: 'x', mode: 'cli', ended: 'x' } };
  const W = await boot('b3', { rows: [todo(1)], background: bg });
  const box = text(W.root.html);
  assert.match(box, /Background conversion is on/);
  assert.match(box, /came by .* ago: the datasets sent to the background go on when this page is closed/);
  assert.doesNotMatch(box, /keep this page open while a dataset converts/);
});

await scenario('the Python server converts by itself: no setup to show', async () => {
  const bg = { ...inactive(), runner: 'thread', active: true, cliScript: null };
  const W = await boot('b4', { rows: [todo(1)], background: bg });
  const box = text(W.root.html);
  assert.match(box, /This server converts the datasets sent to the background itself/);
  assert.ok(!W.root.html.includes('data-dupd-fold="bgsetup"'), 'no setup fold');
});

await scenario('a failed background conversion says why and offers a retry', async () => {
  const bg = { ...inactive(), queue: [{ dataset: '3d/ds1', state: 'failed', error: 'unit_timeout', detail: 'x', finishedAt: 'x' }] };
  const W = await boot('b5', { rows: [todo(1)], background: bg });
  assert.match(text(W.root.html), /Background conversion stopped/);
  assert.ok(/data-dupd="bg-add"[^>]*data-id="3d\/ds1"[^>]*>[\s\S]*?Retry in the background/.test(W.root.html), 'retry in the background');
});

await scenario('a run PHP stopped: the box says why in words, PHP\'s own words folded under Technical details', async () => {
  const bg = { ...inactive(), lastRunAgo: 30, lastRun: { at: 'x', mode: 'http', ended: 'x',
    error: { code: 'out_of_memory', dataset: '3d/ds1', fate: 'failed', detail: 'Allowed memory size of 268435456 bytes exhausted in /home/x/api/_migrations_x5.php' } },
    queue: [{ dataset: '3d/ds1', state: 'failed', error: 'out_of_memory', detail: 'Allowed memory size of 268435456 bytes exhausted in /home/x/api/_migrations_x5.php', finishedAt: 'x' }] };
  consoleErrors.length = 0;
  const W = await boot('b7', { rows: [todo(1)], background: bg });
  const box = text(W.root.html);
  assert.match(box, /The last run stopped on Embryo 1: the server ran out of memory \(on PHP: its memory_limit\)\. That dataset was set aside/);
  // The sentence is words; the server's own words are there, but only folded under Technical details.
  const outside = W.root.html.replace(/<details class="dupd-tech"[^>]*>[\s\S]*?<\/details>/g, '');
  assert.ok(!outside.includes('268435456'), 'no raw PHP message outside the technical details');
  const folds = W.root.html.match(/<details class="dupd-tech"[^>]*>[\s\S]*?<\/details>/g) || [];
  assert.ok(folds.length >= 2, 'the run and the dataset each fold their details: ' + folds.length);
  assert.ok(folds.every((f) => /<pre class="dupd-tech-text">Allowed memory size of 268435456 bytes exhausted/.test(f) && /data-dupd="bg-copy"/.test(f)), folds.join('\n'));
  assert.equal(W.missing.size, 0, [...W.missing].join(','));
  // PHP's words reach the console — once each, whatever the number of redraws of the tab.
  const run = consoleErrors.filter((l) => l.includes('last background run stopped') && l.includes('268435456'));
  const entry = consoleErrors.filter((l) => l.includes('background conversion of 3d/ds1') && l.includes('268435456'));
  assert.equal(run.length, 1, consoleErrors.join('\n'));
  assert.equal(entry.length, 1, consoleErrors.join('\n'));
});

await scenario('a failed step: its words, file:line and calls under Technical details, escaped, with Copy', async () => {
  const detail = 'TypeError: lumen_x5_gd_grey(): Argument #1 must be of type GdImage, bool given <img src=x onerror=alert(1)> (_migrations_x5.php:212) | via lumen_x5_gd_grey _migrations_x5.php:340 < lumen_x5_work _migrations_x5.php:901';
  const bg = { ...inactive(), queue: [{ dataset: '3d/ds1', state: 'failed', error: 'internal_error', detail, finishedAt: 'x' }] };
  const W = await boot('b10', { rows: [todo(1)], background: bg });
  const folds = W.root.html.match(/<details class="dupd-tech"[^>]*>[\s\S]*?<\/details>/g) || [];
  assert.ok(folds.length >= 1, W.root.html);
  assert.ok(folds[0].includes('Technical details'), folds[0]);
  assert.ok(folds[0].includes('(_migrations_x5.php:212) | via lumen_x5_gd_grey _migrations_x5.php:340'), folds[0]);
  assert.ok(!W.root.html.includes('<img src=x'), 'the server text is escaped');
  assert.ok(folds[0].includes('&lt;img src=x onerror=alert(1)&gt;'), folds[0]);
  assert.match(text(W.root.html), /Background conversion stopped an unexpected error on the server/);
  assert.equal(W.missing.size, 0, [...W.missing].join(','));
});

await scenario('Technical details stay open through a repaint; a coded detail is shown once', async () => {
  const bg = { ...inactive(), queue: [{ dataset: '3d/ds1', state: 'failed', error: 'not_applicable', detail: 'nothing to convert here', finishedAt: '2026-12-25T10:00:00Z' }] };
  const W = await boot('b11', { rows: [todo(1)], background: bg });
  const key = 'tech-row:3d/ds1|2026-12-25T10:00:00Z';
  assert.ok(W.root.html.includes(`data-dupd-fold="${key}"`), W.root.html);
  assert.equal((W.root.html.match(/<pre class="dupd-tech-text">nothing to convert here<\/pre>/g) || []).length, 2, 'one fold for the row, one in the background list');
  const outside = W.root.html.replace(/<details class="dupd-tech"[^>]*>[\s\S]*?<\/details>/g, '');
  assert.ok(!outside.includes('nothing to convert here'), 'never also in the sentence');
  W.root.toggle(key, true);
  W.root.click('refresh');
  await waitFor(() => /dupd-scan-done/.test(W.root.html), 'scan end after refresh');
  assert.ok(new RegExp(`data-dupd-fold="${key.replace(/[|.]/g, '\\$&')}" open`).test(W.root.html), 'still open after the repaint');
  assert.ok(!/data-dupd-fold="tech-bg:3d\/ds1\|[^"]*" open/.test(W.root.html), 'the other fold kept its own state (closed)');
});

await scenario('a run killed once: the dataset will be tried again, said so', async () => {
  const bg = { ...inactive(), lastRunAgo: 30, lastRun: { at: 'x', mode: 'http', ended: 'y',
    error: { code: 'time_limit', dataset: '3d/ds1', fate: 'retry', detail: 'Maximum execution time of 30 seconds exceeded' } },
    queue: [{ dataset: '3d/ds1', state: 'queued', deaths: 1, addedAt: 'x', updatedAt: 'x' }] };
  const W = await boot('b8', { rows: [todo(1)], background: bg });
  const box = text(W.root.html);
  assert.match(box, /The last run stopped on Embryo 1: the server stopped the request at its time limit \(on PHP: max_execution_time\)\. It will be tried again at the next run\./);
  assert.ok(!/set aside/.test(box), box);
  assert.equal(W.missing.size, 0, [...W.missing].join(','));
});

await scenario('a run stopped on a dataset taken out meanwhile: named, neither retried nor set aside', async () => {
  const bg = { ...inactive(), lastRunAgo: 30, lastRun: { at: 'x', mode: 'http', ended: 'z',
    error: { code: 'killed', dataset: '3d/ds1', fate: null, detail: 'the previous run stopped without a word' } }, queue: [] };
  const W = await boot('b9', { rows: [todo(1)], background: bg });
  const box = text(W.root.html);
  assert.match(box, /The last run stopped while working on Embryo 1: the host ended the server process without a word/);
  assert.ok(!/set aside|tried again/.test(box), box);
  assert.equal(W.missing.size, 0, [...W.missing].join(','));
});

await scenario('a server without background updates shows nothing of it', async () => {
  const W = await boot('b6', { rows: [todo(1)], background: undefined });
  assert.ok(!/dupd-bg/.test(W.root.html));
  assert.ok(!/data-dupd="bg-add"/.test(W.root.html));
});

console.error = realErr;
if (failures) { console.log(`${failures} scenario(s) failed`); process.exit(1); }
console.log('test_dupd_background: OK');
process.exit(0);
