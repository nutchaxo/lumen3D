// Audit fixes of the worker engine (ij-engine.js): rank radius cap, lazy RGB luminance, pyramid memo under budget pressure,
// reduced-level preview inside the budget, snapshot references resolved at write time, a restore that survives one bad document.
//
// Run: node tests/js/test_audit_f14_engine.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const sandbox = { console, setTimeout, clearTimeout, MessageChannel, performance, TextEncoder, TextDecoder };
sandbox.self = sandbox;
vm.createContext(sandbox);
for (const f of ['ij-core.js', 'ij-analysis.js', 'ij-engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), sandbox, { filename: f });
}
const { IJEngine, IJOps, IJFilters, IJBinary, IJRoi, IJThreshold, IJTiff } = sandbox;
assert.ok(IJEngine && IJOps && IJFilters, 'modules loaded');

// ── helpers ───────────────────────────────────────────────────────────────────────────────────
const A = (x) => Array.from(x);
const P = (x) => JSON.parse(JSON.stringify(x));   // the engine runs in its own realm: compare by value
function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const closers = [];

function client(opts = {}) {
  const log = [];
  const waiters = new Map();
  const hooks = [];
  let n = 0;
  const fake = {
    navigator: {}, onmessage: null,
    postMessage(m) {
      log.push(m);
      if (m.id !== undefined && 'ok' in m) { const w = waiters.get(m.id); if (w) { waiters.delete(m.id); w(m); } }
      else for (const h of hooks) h(m);
    }
  };
  const eng = IJEngine.start(fake, Object.assign({ storage: 'memory', idleMs: 3600000, bandPixels: 1 << 20 }, opts));
  closers.push(() => eng.dispose());
  const c = {
    log, eng, fake, hooks,
    lastId: 0,
    call(cmd, args) { return new Promise((res) => { const id = ++n; c.lastId = id; waiters.set(id, res); fake.onmessage({ data: { id, cmd, args } }); }); },
    async ok(cmd, args) {
      const m = await c.call(cmd, args);
      assert.ok(m.ok, `${cmd} failed: ${m.error && m.error.code}`);
      return m.result;
    },
    async err(cmd, args) {
      const m = await c.call(cmd, args);
      assert.ok(!m.ok, `${cmd} should have failed`);
      return m.error;
    },
    events(name) { return log.filter((m) => m.event === name); },
    // Put `chans` (arrays of W*H bytes) in a new document through a depth-1 projection.
    async makeDoc(W, H, chans, o = {}) {
      const method = o.method || 'max';
      const begin = await c.ok('doc.project.begin', {
        docId: o.docId, name: o.name || 'img', method, width: W, height: H, depth: 1,
        channels: chans.map((_, i) => ({ name: 'C' + (i + 1), color: ['#ffffff', '#00ff00', '#ff0000'][i] || '#ffffff' })),
        calibration: o.calibration || { pixelWidth: 0.5, pixelHeight: 0.5, unit: 'µm' },
        provenance: o.provenance || { datasetId: 'ds1', sessionKey: o.sessionKey || 'ds1|k|0|z|0|0|' + method }
      });
      for (let i = 0; i < chans.length; i++) {
        await c.ok('doc.project.add', { docId: begin.docId, channel: i, y0: 0, rows: H, z0: 0, depth: 1, data: Uint8Array.from(chans[i]) });
      }
      const fin = await c.ok('doc.project.finish', { docId: begin.docId });
      return { id: begin.docId, info: fin.info, begin };
    },
    async pixels(id, ch = 0) {
      const info = await c.ok('doc.info', { docId: id });
      assert.ok(info.width <= 1024 && info.height <= 1024);
      const t = await c.ok('doc.tile', { docId: id, channel: ch, level: 0, tx: 0, ty: 0 });
      return A(t.data);
    }
  };
  return c;
}

function blobImage(W, H, seed) {
  const r = rng(seed);
  const d = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const bump = 120 * Math.exp(-(((x - W * 0.3) ** 2 + (y - H * 0.4) ** 2) / 120)) + 90 * Math.exp(-(((x - W * 0.7) ** 2 + (y - H * 0.7) ** 2) / 60));
    d[y * W + x] = Math.min(255, Math.floor(bump + r() * 40));
  }
  return d;
}


// -- S4-3: rank radius --------------------------------------------------------------------------
{
  const c = client();
  const { id } = await c.makeDoc(4, 4, [Uint8Array.from({ length: 16 }, (_, i) => i * 10)]);
  const e = await c.err('doc.run', { docId: id, op: 'rank', params: { type: 'median', radius: 1001 }, roi: null, channel: 0 });
  assert.equal(e.code, 'IJ_BAD_ARGS');
  await c.ok('doc.run', { docId: id, op: 'rank', params: { type: 'median', radius: 1000 }, roi: null, channel: 0 });
  assert.equal((await c.ok('doc.info', { docId: id })).rev, 1);
}

// -- S5-7: pyramid levels under budget pressure -------------------------------------------------
{
  const W = 4200, H = 1100;
  const full = Uint8Array.from({ length: W * H }, (_, i) => (i * 7 + (i >> 9)) & 255);
  const calls = [];
  const orig = sandbox.IJOps.downsample2;
  sandbox.IJOps.downsample2 = function (img) { calls.push(img.width); return orig.apply(this, arguments); };
  try {
    const c = client({ budgetBytes: 14000000 });
    const { id } = await c.makeDoc(W, H, [full]);
    await c.ok('doc.run', { docId: id, op: 'invert', params: {}, roi: null, channel: 0 });
    await c.ok('doc.run', { docId: id, op: 'invert', params: {}, roi: null, channel: 0 });
    calls.length = 0;
    const tiles = [];
    for (let tx = 0; tx < 2; tx++) tiles.push(await c.ok('doc.tile', { docId: id, channel: 0, level: 2, tx, ty: 0 }));
    for (let tx = 0; tx < 2; tx++) await c.ok('doc.tile', { docId: id, channel: 0, level: 2, tx, ty: 0 });
    assert.ok(calls.length <= 2, 'one downsampling chain for every tile of the level, got ' + calls.length);
    const f = client();
    const fid = (await f.makeDoc(W, H, [full])).id;
    await f.ok('doc.run', { docId: fid, op: 'invert', params: {}, roi: null, channel: 0 });
    await f.ok('doc.run', { docId: fid, op: 'invert', params: {}, roi: null, channel: 0 });
    for (let tx = 0; tx < 2; tx++) {
      const t = await f.ok('doc.tile', { docId: fid, channel: 0, level: 2, tx, ty: 0 });
      assert.deepEqual(A(t.data), A(tiles[tx].data), 'same bytes as an engine with room');
    }
  } finally { sandbox.IJOps.downsample2 = orig; }
}

// -- L6-3: reduced preview equals the block path and respects the budget -------------------------
{
  const W = 101, H = 75;
  const img = blobImage(W, H, 5);
  const run = async (opts) => {
    const c = client(opts);
    const { id } = await c.makeDoc(W, H, [img]);
    const pre = [];
    c.hooks.push((ev) => { if (ev.event === 'preview') pre.push(ev); });
    const r = await c.call('doc.preview', { docId: id, seq: 1, op: 'gaussian', params: { sigma: 4 }, roi: null, channel: 0, level: 2, x0: 13, y0: 9, x1: 95, y1: 70 });
    return { r, pre };
  };
  const a = await run({});
  assert.ok(a.r.ok, 'preview answered');
  assert.equal(a.pre.length, 1);
  // the old block path, computed here: downsample2 of the aligned level-0 block, twice
  const s = 4;
  const lx0 = Math.floor(13 / s), ly0 = Math.floor(9 / s);
  let cur = { width: W, height: H, bitDepth: 8, data: img };
  for (let l = 0; l < 2; l++) {
    const nw = Math.ceil(cur.width / 2), nh = Math.ceil(cur.height / 2);
    const out = sandbox.IJOps.downsample2(cur);
    cur = { width: nw, height: nh, bitDepth: 8, data: out.data || out };
  }
  const apron = IJFilters.gaussianApron(1, 0.002, 8);
  const wx0 = Math.max(0, lx0 - apron), wy0 = Math.max(0, ly0 - apron);
  const wx1 = Math.min(cur.width, Math.ceil(95 / s) + apron), wy1 = Math.min(cur.height, Math.ceil(70 / s) + apron);
  const work = new Uint8Array((wx1 - wx0) * (wy1 - wy0));
  for (let y = wy0; y < wy1; y++) for (let x = wx0; x < wx1; x++) work[(y - wy0) * (wx1 - wx0) + x - wx0] = cur.data[y * cur.width + x];
  const g = IJFilters.gaussian({ width: wx1 - wx0, height: wy1 - wy0, bitDepth: 8, data: work }, 1, 1, { accuracy: 0.002 }).data;
  const pv = a.pre[0];
  assert.equal(pv.level, 2);
  for (let y = 0; y < pv.h; y++) for (let x = 0; x < pv.w; x++) {
    assert.equal(pv.channels[0][y * pv.w + x], g[(ly0 + y - wy0) * (wx1 - wx0) + (lx0 + x - wx0)], `level preview ${x},${y}`);
  }
  // an engine that has no room for the preview's copies refuses instead of allocating
  const tiny = await run({ budgetBytes: 9000 });
  assert.equal(tiny.r.ok, false);
  assert.equal(tiny.r.error.code, 'IJ_OVER_BUDGET');
}

// -- L6-8: a snapshot taken while the baseline is being written references it -------------------
{
  const base = IJEngine.createMemoryStorage();
  let release = null; const gate = new Promise((r) => { release = r; });
  const stored = [];
  const slow = Object.assign({}, base, {
    async putSnapshot(k, s) { if (s.kind === 'baseline') await gate; stored.push({ kind: s.kind, rec: s }); return base.putSnapshot(k, s); }
  });
  const key = 'ds1|late|0';
  const a = client({ storage: slow });
  const W = 16, H = 12;
  const planes = [0, 1, 2].map((k) => Uint8Array.from({ length: W * H }, (_, i) => (i * (k + 3)) & 255));
  const m0 = await a.makeDoc(W, H, planes, { sessionKey: key });
  const d = { docId: m0.id };
  await a.ok('doc.run', { docId: d.docId, op: 'invert', params: {}, roi: null, channel: 0 });
  const fl = a.eng.flush ? a.eng.flush() : null;
  release();
  await a.eng.whenIdle();
  if (fl) await fl;
  const snap = stored.find((x) => x.kind === 'snapshot');
  assert.ok(snap, 'a snapshot was written');
  const withData = snap.rec.channels.filter((c) => c.data).length;
  assert.equal(withData, 1, 'only the edited channel is stored by value');
  assert.equal(snap.rec.channels.filter((c) => c.sameAsBaseline).length, 2);
  const b = client({ storage: base });
  await b.ok('session.restore', { key });
  assert.deepEqual(await b.pixels(d.docId, 0), A(planes[0]).map((v) => 255 - v), 'restore gives the edited image');
  assert.deepEqual(await b.pixels(d.docId, 1), A(planes[1]));
}

// -- L6-2: one unreadable document does not stop the restore ------------------------------------
{
  const base = IJEngine.createMemoryStorage();
  const key = 'ds1|multi|0';
  const a = client({ storage: base });
  const ids = [];
  for (let k = 0; k < 3; k++) {
    const d = { docId: (await a.makeDoc(8, 8, [Uint8Array.from({ length: 64 }, (_, i) => i + k)], { sessionKey: key, docId: undefined })).id };
    ids.push(d.docId);
  }
  await a.eng.whenIdle();
  a.eng.dispose();
  const broken = Object.assign({}, base, {
    load(k, what) { if (what && what.docId === ids[1]) { const e = new Error('lost'); e.code = 'IJ_STORAGE_FAILED'; return Promise.reject(e); } return base.load(k, what); }
  });
  const quiet = console.error; console.error = () => {};
  const b = client({ storage: broken });
  const res = await b.ok('session.restore', { key });
  console.error = quiet;
  assert.deepEqual(P(res.docIds).sort(), [ids[0], ids[2]].sort());
  assert.ok(res.warnings.some((w) => w.docId === ids[1] && w.code === 'IJ_RESTORE_FAILED'));
  const again = client({ storage: base });
  const res2 = await again.ok('session.restore', { key });
  assert.equal(res2.docIds.length, 3, 'the stored copy of the failed document is kept');
}

console.log('audit f14 engine: OK');
for (const f of closers) f();
process.exit(0);
