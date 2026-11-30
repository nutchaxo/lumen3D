// Upload worker: a throttled/crashed file_done is retried, a cancel wakes sleeping backoffs
// (no leaked slot), a fatal stop clears a pause; migration worker: an aborted prepare answers
// aborted; packTracks skips null coordinates.
//
// Run: node tests/js/test_audit_f59_workers.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const src = readFileSync(path.join(ROOT, 'js/workers/upload-worker.js'), 'utf8');

function makeWorker({ fetchImpl, subtle = true }) {
  // ── virtual clock ──
  let now = 0, nextId = 1;
  const timers = new Map();
  const setTimeoutV = (fn, ms) => { const id = nextId++; timers.set(id, { at: now + (ms || 0), fn }); return id; };
  const clearTimeoutV = (id) => { timers.delete(id); };
  async function advance(ms) {
    const end = now + ms;
    for (;;) {
      await flush();
      let next = null;
      for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next.t.at)) next = { id, t };
      if (!next) break;
      timers.delete(next.id);
      now = Math.max(now, next.t.at);
      next.t.fn();
    }
    now = end;
    await flush();
  }
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

  const posted = [];
  const listeners = {};
  const self = {
    postMessage: (m) => posted.push(m),
    addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
    crypto: subtle ? { subtle: { digest: async () => new Uint8Array(32).buffer } } : {},
  };
  class AC {
    constructor() { this.signal = { aborted: false, _l: [] }; }
    abort() { this.signal.aborted = true; this.signal._l.forEach((f) => f()); }
  }
  const ctx = vm.createContext({
    self, console, setTimeout: setTimeoutV, clearTimeout: clearTimeoutV, Date: { now: () => now },
    AbortController: AC, TextEncoder, Uint8Array, Object, Math, Array, JSON, Promise, Map, Set,
    encodeURIComponent, String, Number, Error, fetch: (url, init) => fetchImpl(url, init),
    crypto: self.crypto,
  });
  vm.runInContext(src, ctx, { filename: 'upload-worker.js' });
  const send = (msg) => self.onmessage({ data: msg });
  const fire = (ev) => (listeners[ev] || []).forEach((f) => f());
  return { send, advance, posted, fire, flush };
}

const file = (size) => ({ slice: () => ({ arrayBuffer: async () => new ArrayBuffer(size) }) });
const job = (over = {}) => ({ ds: '3d/a', path: 'metadata.json', file: file(10), size: 10, chunkSize: 1 << 23, tier: 0, order: 0, ...over });
const ok = (body = {}) => ({ status: 200, ok: true, json: async () => body });
const types = (w) => w.posted.map((m) => m.type);


const chunkOk = (url) => String(url).includes('action=chunk');

// 1. file_done answered 503 twice then 200: one file-done, no file-error.
{
  let done = 0;
  const w = makeWorker({ fetchImpl: async (url) => {
    if (chunkOk(url)) return ok({ ok: true });
    if (String(url).includes('action=file_done')) {
      if (++done <= 2) return { status: 503, ok: false, json: async () => ({}) };
      return ok({ state: 'staged' });
    }
    return ok({});
  } });
  w.send({ type: 'config', endpoint: 'http://h/api/upload.php', parallel: 1 });
  w.send({ type: 'enqueue', jobs: [job()] });
  await w.advance(2000);
  assert.ok(!types(w).includes('idle'), 'not idle while the close is backing off');
  await w.advance(60000);
  assert.equal(types(w).filter((x) => x === 'file-done').length, 1);
  assert.ok(!types(w).includes('file-error'));
  assert.equal(done, 3);
}

// 2. abort during the file_done backoff does not leak an active slot.
{
  let closing = true;
  const w = makeWorker({ fetchImpl: async (url) => {
    if (chunkOk(url)) return ok({ ok: true });
    if (String(url).includes('action=file_done') && closing) throw new TypeError('down');
    return ok({ state: 'staged' });
  } });
  w.send({ type: 'config', endpoint: 'http://h/api/upload.php', parallel: 1 });
  w.send({ type: 'enqueue', jobs: [job()] });
  await w.advance(500);
  w.send({ type: 'abort' });
  await w.advance(100);
  closing = false;
  const before = types(w).length;
  w.send({ type: 'enqueue', jobs: [job({ path: 'n.bin' })] });
  await w.advance(2000);
  assert.ok(types(w).slice(before).includes('file-done'));
  assert.ok(types(w).slice(before).includes('idle'), 'the next run reaches idle');
}

// 3. a fatal stop while paused: the next enqueue runs.
{
  let status = 200; let chunks = 0;
  const w = makeWorker({ fetchImpl: async (url) => {
    if (chunkOk(url)) { chunks++; return status === 401 ? { status: 401, ok: false, json: async () => ({}) } : ok({ ok: true }); }
    return ok({ state: 'staged' });
  } });
  w.send({ type: 'config', endpoint: 'http://h/api/upload.php', parallel: 1 });
  status = 401;
  w.send({ type: 'enqueue', jobs: [job()] });
  w.send({ type: 'pause' });
  await w.advance(500);
  w.send({ type: 'abort' });
  w.send({ type: 'pause' });
  w.send({ type: 'resume' });
  status = 200;
  const before = chunks;
  w.send({ type: 'enqueue', jobs: [job({ path: 'z.bin' })] });
  await w.advance(500);
  assert.ok(chunks > before, 'a chunk is posted');
  // the enqueue message carries the manager's pause state
  w.send({ type: 'enqueue', paused: true, jobs: [job({ path: 'p.bin' })] });
  const c2 = chunks;
  await w.advance(500);
  assert.equal(chunks, c2, 'paused enqueue sends nothing');
}

// 4. migration worker: an aborted prepare answers prepared ok:false aborted:true.
{
  const out = [];
  const self = { location: { href: 'http://h/js/workers/migration-worker.js?v=7' }, postMessage: (m) => out.push(m),
    addEventListener() {}, removeEventListener() {}, onmessage: null };
  const ctx = vm.createContext({ self, console, URL, URLSearchParams, Blob, Response, AbortController, performance,
    setTimeout, clearTimeout,
    fetch: (url, init = {}) => new Promise((_, rej) => {
      if (init.signal) init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }) });
  ctx.self = self;
  ctx.importScripts = (rel) => {
    const clean = rel.split('?')[0].replace(/^\.\.\//, 'js/');
    vm.runInContext(readFileSync(path.join(ROOT, clean), 'utf8'), ctx, { filename: clean });
  };
  vm.runInContext(readFileSync(path.join(ROOT, 'js/workers/migration-worker.js'), 'utf8'), ctx);
  self.onmessage({ data: { type: 'config', endpoint: 'http://h/api/migrations.php', csrf: 't' } });
  self.onmessage({ data: { type: 'prepare', reqId: 9, migration: 'm002-planes', dataset: '3d/ds', datasetBase: 'http://h/DATA_WEB/3d/ds/' } });
  await new Promise((r) => setTimeout(r, 50));
  self.onmessage({ data: { type: 'abort', reqId: 9 } });
  for (let i = 0; i < 200 && !out.find((m) => m.type === 'prepared'); i++) await new Promise((r) => setTimeout(r, 5));
  const m = out.find((x) => x.type === 'prepared');
  assert.ok(m && m.ok === false && m.aborted === true, JSON.stringify(m));
}

// 5. packTracks: null / empty coordinates are malformed, not the origin.
{
  const tctx = { console, Math, Number, String, Object, Array, Map, Set, JSON, Error,
    Float32Array, Float64Array, Int16Array, Int32Array, Uint8Array, Uint16Array, Uint32Array };
  tctx.self = { postMessage() {} };
  vm.createContext(tctx);
  vm.runInContext(readFileSync(path.join(ROOT, 'js/workers/tracks-load-worker.js'), 'utf8'), tctx);
  const data = tctx.self.packTracks({ schema: 'iribhm-tracks-v1', timepoints: [1, 2], cells: {
    a: { id: 'a', track_id: 1, region: 'R', color: '#fff', parent: '', daughters: [],
      positions: { 1: [null, null, null], 2: [1, 2, 3] }, raw_positions: { 2: [null, 0, 0] } } } });
  assert.equal(data.malformed, 1);
  assert.deepEqual(Array.from(data.counts), [0, 1]);
}
console.log('ok test_audit_f59_workers');

// A closed-at-enqueue empty file whose close is throttled once: the run still ends in idle.
{
  let done = 0;
  const w = makeWorker({ fetchImpl: async (url) => {
    if (chunkOk(url)) return ok({ ok: true });
    if (String(url).includes('action=file_done')) {
      if (++done === 1) return { status: 503, ok: false, json: async () => ({}) };
      return ok({ state: 'staged' });
    }
    return ok({});
  } });
  w.send({ type: 'config', endpoint: 'http://h/api/upload.php', parallel: 1 });
  w.send({ type: 'enqueue', jobs: [job({ path: 'empty.txt', file: file(0), size: 0 })] });
  await w.advance(60000);
  assert.equal(types(w).filter((x) => x === 'file-done').length, 1);
  assert.ok(types(w).includes('idle'), 'idle after the empty file closes on retry');
}

// A failed csrf refresh is a network loss, not an expired session.
{
  const w = makeWorker({ fetchImpl: async (url) => {
    if (chunkOk(url)) return { status: 403, ok: false, json: async () => ({ error: 'csrf' }) };
    return ok({});
  } });
  w.send({ type: 'config', endpoint: 'http://h/api/upload.php', csrf: 'old', parallel: 1 });
  w.send({ type: 'enqueue', jobs: [job()] });
  await w.advance(500);
  assert.ok(types(w).includes('csrf-stale'), 'worker asks for a token');
  w.send({ type: 'csrf', csrf: 'old', failed: true });
  await w.advance(100);
  const f = w.posted.find((m) => m.type === 'fatal');
  assert.ok(f && f.reason === 'network', 'fatal network');
}
console.log('ok f59 extra');
