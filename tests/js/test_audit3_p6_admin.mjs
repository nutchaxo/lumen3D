// Audit 3 / P6: dataset write refusals worded from `code`, a pause asked during the
// scan reported as paused, Resume cancelling it.
//
// Run: node tests/js/test_audit3_p6_admin.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

// ── A. datasetWriteRefusal ──
{
  const src = readFileSync(path.join(ROOT, 'js/pages/admin/tab-datasets.js'), 'utf8');
  const m = src.match(/\nfunction datasetWriteRefusal\([^\n]*\) \{\n[\s\S]*?\n\}\n/);
  assert.ok(m, 'datasetWriteRefusal is defined');
  const toasts = []; let reloads = 0;
  const ctx = vm.createContext({ t: (k) => k, toast: (k) => toasts.push(k), loadDatasets: () => { reloads++; } });
  vm.runInContext(`${m[0]};globalThis.f = datasetWriteRefusal;`, ctx);
  assert.equal(ctx.f(0, { code: 'dataset_not_found' }), true, 'code alone (gallery delete passes no status)');
  assert.equal(ctx.f(404, null), true);
  assert.equal(ctx.f(0, { error: 'dataset_not_found' }), true);
  assert.equal(reloads, 3);
  assert.equal(ctx.f(0, { code: 'metadata_unreadable' }), true);
  assert.equal(ctx.f(409, { error: 'metadata_unreadable' }), true);
  assert.equal(toasts.filter((k) => k === 'admin.metadataUnreadable').length, 2);
  assert.equal(ctx.f(500, { error: 'other' }), false);
}

// ── E. a pause during the scan ──
{
  const posts = [];
  globalThis.Utils = { DATASET_TYPES: ['3d', '2d', 'live'] };
  globalThis.I18n = { t: (k) => k };
  globalThis.document = { baseURI: 'http://h/', getElementById: () => null };
  globalThis.window = { isSecureContext: true, addEventListener() {}, location: { origin: 'http://h' } };
  Object.defineProperty(globalThis, 'crypto', { value: { subtle: {} }, configurable: true });
  globalThis.Worker = class { postMessage(m) { posts.push(m.type); } terminate() {} };
  let release;
  const gate = new Promise((r) => { release = r; });
  globalThis.fetch = async (url) => {
    if (String(url).includes('action=limits')) await gate;
    return { status: 200, ok: true, text: async () => JSON.stringify({ ok: true, datasets: [] }) };
  };
  const M = await import(pathToFileURL(path.join(ROOT, 'js/pages/admin/upload-manager.js')).href);
  const run = M.startImport([]);
  assert.equal(M.getState().phase, 'scanning');
  assert.equal(M.isBusy(), true);
  assert.equal(M.isPaused(), false);
  M.pause();
  assert.equal(M.isPaused(), true, 'the pending pause is reported');
  assert.equal(M.isBusy(), false, 'so the UI offers Resume, not Pause');
  assert.equal(M.hasUnfinishedWork(), true, 'the exit guard still sees the run');
  M.resume();
  assert.equal(M.isPaused(), false);
  assert.equal(M.isBusy(), true);
  release();
  await run;
  M.cancelAll();
}
console.log('audit3 p6 admin: OK');
