// Audit fixes of the worker engine, wave 2: lazy RGB luminance (S4-2, L6-7) and the memory room asked before a TIFF is decoded (S14-2, S6-1).
// Run: node tests/js/test_audit_s2_w2_engine.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const sandbox = { console, setTimeout, clearTimeout, MessageChannel, performance, TextEncoder, TextDecoder, DecompressionStream, Response, Blob };
sandbox.self = sandbox;
vm.createContext(sandbox);
for (const f of ['ij-core.js', 'ij-analysis.js', 'ij-proc-shared.js', 'ij-proc-lib.js', 'ij-proc-io.js', 'ij-proc-roi.js', 'ij-proc-ana.js', 'ij-engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), sandbox, { filename: f });
}
const { IJEngine } = sandbox;
const closers = [];

function client(opts = {}) {
  const waiters = new Map();
  let n = 0;
  const fake = { navigator: {}, onmessage: null, postMessage(m) { if (m.id !== undefined && 'ok' in m) { const w = waiters.get(m.id); if (w) { waiters.delete(m.id); w(m); } } } };
  const eng = IJEngine.start(fake, Object.assign({ storage: 'memory', idleMs: 3600000, bandPixels: 1 << 20 }, opts));
  closers.push(() => eng.dispose());
  const call = (cmd, args) => new Promise((res) => { const id = ++n; waiters.set(id, res); fake.onmessage({ data: { id, cmd, args } }); });
  return {
    eng, call,
    async ok(cmd, args) { const m = await call(cmd, args); assert.ok(m.ok, `${cmd} failed: ${m.error && m.error.code}`); return m.result; },
    async err(cmd, args) { const m = await call(cmd, args); assert.ok(!m.ok, `${cmd} should have failed`); return m.error; }
  };
}

let passed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL ' + name); throw e; } }

const rgbImage = (W, H) => ({
  name: 'rgb', width: W, height: H, bitDepth: 8, rgb: true, nZ: 1, nT: 1, calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'pixel' },
  channels: ['Red', 'Green', 'Blue'].map((n, ch) => ({ name: n, color: ['#ff0000', '#00ff00', '#0000ff'][ch], display: { min: 0, max: 255, lut: n, invert: false },
    planes: [Uint8Array.from({ length: W * H }, (_, i) => (i * (7 + ch * 3) + ch * 31) & 255)] }))
});

await test('an RGB measurement builds the luminance plane only for Skewness / Kurtosis', async () => {
  const c = client();
  const { docId } = await c.ok('doc.import', { image: rgbImage(16, 12) });
  const doc = c.eng.inspectDoc(docId);
  await c.ok('doc.histogram', { docId });
  const base = await c.ok('doc.stats', { docId, channel: 0, measurements: ['area', 'mean', 'areaFraction'] });
  assert.ok(!doc.lumCache, 'no luminance plane for mean / area / %Area / histogram');
  assert.equal(base.row.areaFraction, 0);
  const sk = await c.ok('doc.stats', { docId, channel: 0, measurements: ['mean', 'skewness', 'kurtosis'] });
  assert.ok(doc.lumCache, 'built when a moment is asked');
  assert.ok(Number.isFinite(sk.row.skewness) && Number.isFinite(sk.row.kurtosis));
});

await test('a TIFF read is given the engine room before any plane is allocated', async () => {
  const { buildTiff } = await import('./ij_io_support.mjs');
  const W = 256, H = 256;
  const planes = Array.from({ length: 4 }, () => new Uint16Array(W * H));
  const deflate = buildTiff({ width: W, height: H, bitDepth: 16, planes: planes.map((p) => p.slice()), compression: 'deflate', predictor: 2, rowsPerStrip: 64, bigEndian: true, description: 'ImageJ=1.54p\nimages=4\nslices=4\n' });
  // 4 planes of 128 KiB: the file itself is tiny, the decoded stack (512 KiB) does not fit the budget
  const open = async (bytes, budgetBytes) => client({ budgetBytes }).err('doc.open', { bytes });
  assert.equal((await open(deflate, 400000)).code, 'IJ_OVER_BUDGET');
  const ok = await client({ budgetBytes: 64 << 20 }).call('doc.open', { bytes: deflate });
  assert.ok(ok.ok, 'a roomy engine still opens it');

  const raw = buildTiff({ width: W, height: H, bitDepth: 16, planes: planes.map((p) => p.slice()), bigEndian: true, description: 'ImageJ=1.54p\nimages=4\nslices=4\n' });
  assert.equal((await open(raw, 600000)).code, 'IJ_OVER_BUDGET', 'the uncompressed branch is checked after decode too');

  // the room must reach the readers themselves: a check after the decode would refuse the same file, only too late
  const seen = [];
  const wrap = (mod, label) => {
    const orig = mod.read;
    mod.read = function (bytes, name, opts) { seen.push({ label, room: !!opts && typeof opts.room === 'function' }); return orig.apply(this, arguments); };
    return () => { mod.read = orig; };
  };
  const undo = [wrap(sandbox.IJLocalTiff, 'local'), wrap(sandbox.IJTiff, 'plain')];
  try {
    await client({ budgetBytes: 64 << 20 }).call('doc.open', { bytes: deflate });
    await client({ budgetBytes: 64 << 20 }).call('doc.open', { bytes: raw });
  } finally { undo.forEach((u) => u()); }
  assert.deepEqual(seen.map((s) => s.label), ['local', 'plain']);
  assert.ok(seen.every((s) => s.room), 'both readers are handed the engine room before they allocate planes');

  // the macro file path (E.decodeImage) hands the room to the same readers
  const { rt } = await import('./ij_macro_rt_support.mjs');
  const t = await rt({ packages: ['lib', 'io', 'multi', 'geom', 'roi', 'ana'] });
  Object.assign(t.W, { DecompressionStream, Response });
  try {
    let kit = null;
    const spec = t.W.IJOpRegistry.getCommand('macro.run');
    const prev = spec.handler;
    spec.handler = (a, E) => { kit = E; return prev(a, E); };
    await t.run('print(1);');
    assert.ok(kit && typeof kit.decodeImage === 'function', 'the engine kit offers decodeImage');
    const seen2 = [];
    const wrap2 = (mod, label) => {
      const orig = mod.read;
      mod.read = function (bytes, name, opts) { seen2.push({ label, room: !!opts && typeof opts.room === 'function' }); return orig.apply(this, arguments); };
      return () => { mod.read = orig; };
    };
    const undo2 = [wrap2(t.W.IJLocalTiff, 'local'), wrap2(t.W.IJTiff, 'plain')];
    try {
      await kit.decodeImage(deflate, { name: 'a.tif', kind: 'tiff' });
      await kit.decodeImage(raw, { name: 'b.tif', kind: 'tiff' });
    } finally { undo2.forEach((u) => u()); }
    assert.deepEqual(seen2.map((s) => s.label), ['local', 'plain']);
    assert.ok(seen2.every((s) => s.room), 'decodeImage hands the engine room to both readers');
  } finally { t.close(); }
});

await test('Analyze Particles bills its per-particle objects and refuses past the budget (S7-9)', async () => {
  const W = 512, H = 512;
  const px = new Uint8Array(W * H);
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (((x + y) >> 1) % 2 === 0) px[y * W + x] = 255;
  const img = { name: 'dots', width: W, height: H, bitDepth: 8, nZ: 1, nT: 1, calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'pixel' }, channels: [{ name: 'c', color: '#fff', planes: [px] }] };
  const small = client({ budgetBytes: 8 << 20 });
  const { docId } = await small.ok('doc.import', { image: img });
  const e = await small.err('doc.particles', { docId, channel: 0, opts: { minSize: 0 }, measureImage: false });
  assert.equal(e.code, 'IJ_OVER_BUDGET');
  const big = client({ budgetBytes: 1 << 30 });
  const r = await big.ok('doc.import', { image: img });
  const res = await big.ok('doc.particles', { docId: r.docId, channel: 0, opts: { minSize: 0 }, measureImage: false });
  assert.equal(res.summary.count, res.rows.length);
  assert.ok(res.rows.length > 10000);
});

await test('keepParticles:false changes nothing but the retained list (S7-9)', async () => {
  const { IJParticles } = sandbox;
  const W = 40, H = 30, m = new Uint8Array(W * H);
  let seed = 7;
  for (let i = 0; i < m.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; m[i] = (seed >> 8) % 3 === 0 ? 1 : 0; }
  const seen = (keep) => { const calls = []; const r = IJParticles.analyze(m, W, H, { sink: (rec, pix, np, i) => calls.push([i, np, Array.from(pix.slice(0, np))]), keepParticles: keep }); return { r, calls }; };
  const a = seen(true), b = seen(false);
  assert.equal(b.r.particles.length, 0);
  for (const k of ['count', 'totalArea', 'averageSize', 'areaFraction', 'percentArea']) assert.equal(b.r[k], a.r[k]);
  assert.deepEqual(b.calls, a.calls);
});

await test('a Masks image of a noisy picture is not billed per particle (S7-9)', async () => {
  const W = 1024, H = 1024;
  const px = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x & 1) === 0 && (y & 1) === 0) px[y * W + x] = 255;
  const img = { name: 'checker', width: W, height: H, bitDepth: 8, nZ: 1, nT: 1, calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'pixel' }, channels: [{ name: 'c', color: '#fff', planes: [px] }] };
  const c = client({ budgetBytes: 48 << 20 });
  const { docId } = await c.ok('doc.import', { image: img });
  const m = await c.call('doc.run', { docId, op: 'particleImage', params: { show: 'masks', opts: {} } });
  assert.ok(m.ok, 'refused: ' + (m.error && m.error.code));
});

await test('library stream tokens keep their bytes counted until finish or abort (S19-5)', async () => {
  const c = client({ budgetBytes: 4 << 20 });
  const begin = (n) => c.call('doc.stack.begin', { width: 512, height: 512, depth: n, channels: [{ name: 'a', color: '#fff' }], name: 's' });
  const first = await begin(6);           // 1.5 MiB held
  assert.ok(first.ok, first.error && first.error.code);
  const second = await begin(12);         // 3 MiB: does not fit beside the first
  assert.ok(!second.ok && second.error.code === 'IJ_OVER_BUDGET');
  assert.ok((await c.call('doc.stack.abort', { token: first.result.token })).ok);
  const again = await begin(12);
  assert.ok(again.ok, 'admitted once the first stream is aborted');
  await c.call('doc.stack.abort', { token: again.result.token });
});

await test('a finished stream does not count its bytes twice (S19-5)', async () => {
  const c = client({ budgetBytes: 3 << 20 });
  const b = await c.call('doc.stack.begin', { width: 512, height: 512, depth: 8, channels: [{ name: 'a', color: '#fff' }], name: 's' });   // 2 MiB
  assert.ok(b.ok);
  const f = await c.call('doc.stack.finish', { token: b.result.token });
  assert.ok(f.ok, f.error && f.error.code);
});

await test('the oldest library token gives its hold back when evicted (S19-5)', async () => {
  const c = client({ budgetBytes: 3 << 20 });
  const mk = () => c.call('doc.stack.begin', { width: 256, height: 256, depth: 2, channels: [{ name: 'a', color: '#fff' }], name: 's' });
  for (let i = 0; i < 12; i++) assert.ok((await mk()).ok, 'begin ' + i);
});

await test('putMeta drops an oversized ROI list before the annotations and LUTs (S5-5)', async () => {
  const c = client();
  const rois = Array.from({ length: 40000 }, (_, i) => ({ type: 'polygon', name: 'r' + i, points: Array.from({ length: 6 }, (_, k) => [i + k, k]) }));
  const lut = Array.from({ length: 768 }, (_, i) => i & 255);
  const out = await c.ok('session.putMeta', { key: 'k1', rois, annotations: { a: { visible: true, items: [{ t: 1 }] } }, luts: { mine: lut } });
  const keys = (out.dropped || []).map((d) => d.key);
  assert.ok(keys.includes('rois'));
  assert.ok(!keys.includes('annotations') && !keys.includes('luts'));
  assert.ok((out.dropped || []).every((d) => d.code === 'IJ_LAY_META_TOO_LARGE'));
});

for (const f of closers) f();
console.log(`test_audit_s2_w2_engine: ${passed} passed`);
