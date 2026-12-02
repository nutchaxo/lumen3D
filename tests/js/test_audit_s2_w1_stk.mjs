// Stack / multi / geometry ops of the Advanced Studio: reservations match the bytes allocated, long loops yield and can be cancelled.
// Run: node tests/js/test_audit_s2_w1_stk.mjs
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadContext } from './ij_stk_support.mjs';

const ctx = loadContext();
const R = ctx.IJOpRegistry;
const cancelled = () => Object.assign(new Error('c'), { code: 'IJ_CANCELLED' });

const mkIo = (budget, o = {}) => {
  let used = 0, ticks = 0;
  const io = {
    docIds: o.docIds || [], readDoc: o.readDoc, channel: null, region: null, pos: { z: 0, t: 0 }, ticks: [],
    async tick(f) { ticks++; io.ticks.push(f); if (o.cancelAfterTick && ticks >= o.cancelAfterTick) io.cancelNow = true; io.check(); },
    check() { if (io.cancelNow) throw cancelled(); },
    release() {}, dep: () => null,
    reserve(n) { used += n; if (used > budget) throw Object.assign(new Error('over'), { code: 'IJ_OVER_BUDGET' }); },
    get used() { return used; }, get tickCount() { return ticks; }
  };
  return io;
};
const ctorOf = (bd) => (bd === 8 ? Uint8Array : bd === 16 ? Uint16Array : Float32Array);
let uid = 0;
const view = (o) => {
  const W = o.w, H = o.h, bd = o.bd || 8, nC = o.rgb ? 3 : (o.nC || 1), nZ = o.nZ || o.n || 1, nT = o.nT || 1;
  const C = ctorOf(bd);
  const channels = [];
  for (let c = 0; c < nC; c++) {
    const planes = [];
    for (let i = 0; i < nZ * nT; i++) { const p = new C(W * H); if (o.fill) for (let k = 0; k < p.length; k++) p[k] = (k * 7 + i * 13 + c * 3) % 251; planes.push(p); }
    channels.push(Object.freeze({ data: planes[0], planes, name: o.rgb ? ['Red', 'Green', 'Blue'][c] : 'C' + (c + 1), color: '#ffffff', display: { min: 0, max: 255, lut: 'Grays', invert: false } }));
  }
  return Object.freeze({ id: o.id || 'd' + (++uid), name: 'v', width: W, height: H, bitDepth: bd, rgb: !!o.rgb, nZ, nT, hyperstack: !!o.hyper, channels, active: 0, z: 0, t: 0,
    calibration: { pixelWidth: 1, pixelHeight: 1, pixelDepth: 1, unit: 'pixel' }, visible: channels.map(() => true), mode: 'gray', labels: null });
};
const rejects = async (p, code) => { try { await p; } catch (e) { assert.equal(e.code, code, e.message); return; } assert.fail('should have been refused with ' + code); };
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('  ok  ' + name); };

await test('Images to Stack reserves what it allocates: nothing for same-size same-depth', async () => {
  const a = view({ id: 'a', w: 16, h: 16, n: 3 }), b = view({ id: 'b', w: 16, h: 16, n: 2 });
  const io = mkIo(1e9, { docIds: ['a', 'b'], readDoc: (id) => (id === 'a' ? a : b) });
  await R.get('stkImagesToStack').run(a, { method: 'center' }, null, io);
  assert.equal(io.used, 0);
});

await test('Images to Stack reserves the widened bytes of mixed depths', async () => {
  const a = view({ id: 'a', w: 16, h: 16, n: 2, bd: 8 }), b = view({ id: 'b', w: 16, h: 16, n: 3, bd: 16 });
  const io = mkIo(1e9, { docIds: ['a', 'b'], readDoc: (id) => (id === 'a' ? a : b) });
  await R.get('stkImagesToStack').run(a, {}, null, io);
  assert.equal(io.used, 2 * 16 * 16 * 2);
});

await test('Combine refuses an output over the budget', async () => {
  const a = view({ id: 'a', w: 256, h: 256, n: 64 }), b = view({ id: 'b', w: 256, h: 256, n: 64 });
  const io = mkIo(8e6, { docIds: ['a', 'b'], readDoc: (id) => (id === 'a' ? a : b) });
  await rejects(R.get('stkCombine').run(a, {}, null, io), 'IJ_OVER_BUDGET');
});

await test('Stack to RGB of a composite and Merge Channels to RGB refuse over the budget', async () => {
  const comp = view({ w: 256, h: 256, nC: 3, nZ: 64, hyper: true });
  await rejects(R.get('stkStackToRgb').run(comp, {}, null, mkIo(8e6)), 'IJ_OVER_BUDGET');
  const srcs = [0, 1].map((i) => view({ id: 's' + i, w: 256, h: 256, n: 64 }));
  const io = mkIo(8e6, { docIds: ['s0', 's1'], readDoc: (id) => srcs[+id[1]] });
  await rejects(R.get('mergeChannels').run(srcs[0], { rgb: true, sources: [{ slot: 0, docId: 's0' }, { slot: 1, docId: 's1' }] }, null, io), 'IJ_OVER_BUDGET');
});

await test('Insert yields between planes and stops when cancelled', async () => {
  const d = view({ w: 8, h: 8, n: 16 }), s = view({ w: 4, h: 4, n: 1 });
  const E = mkIo(1e9, { cancelAfterTick: 1 });
  await rejects(ctx.IJStk.insertPlanes(d, s, 0, 0, E), 'IJ_CANCELLED');
  assert.ok(E.tickCount >= 1);
  assert.equal((await ctx.IJStk.insertPlanes(d, s, 0, 0)).length, 16);
});

await test('Statistics of an RGB stack equal those of its grey stack, and can be cancelled', async () => {
  const rgb = view({ w: 8, h: 8, n: 16, rgb: true });
  const grey = view({ w: 8, h: 8, n: 16 });
  for (let i = 0; i < 16; i++) for (let k = 0; k < 64; k++) { const v = (k * 5 + i * 11) % 256; for (const ch of rgb.channels) ch.planes[i][k] = v; grey.channels[0].planes[i][k] = v; }
  const a = await R.get('stkStats').run(rgb, {}, null, mkIo(1e9));
  const b = await R.get('stkStats').run(grey, {}, null, mkIo(1e9));
  for (const key of ['voxels', 'mean', 'stdDev', 'min', 'max', 'mode', 'median']) assert.equal(a[key], b[key], key);
  const io = mkIo(1e9, { cancelAfterTick: 1 });
  await rejects(R.get('stkStats').run(rgb, {}, null, io), 'IJ_CANCELLED');
  assert.ok(io.tickCount >= 1);
  const full = mkIo(1e9);
  await R.get('stkStats').run(grey, {}, null, full);
  assert.ok(full.ticks[full.ticks.length - 1] >= 0.9, 'progress reaches the end, got ' + full.ticks[full.ticks.length - 1]);
});

await test('8-bit palette and colour yield and can be cancelled', async () => {
  const rgb = view({ w: 8, h: 8, n: 16, rgb: true, fill: true });
  const io = mkIo(1e9, { cancelAfterTick: 1 });
  await rejects(R.get('stk8BitPalette').run(rgb, { colors: 16 }, null, io), 'IJ_CANCELLED');
  const io2 = mkIo(1e9, { cancelAfterTick: 1 });
  await rejects(R.get('stk8BitColor').run(rgb, { colors: 16 }, null, io2), 'IJ_CANCELLED');
  const ok = await R.get('stk8BitPalette').run(rgb, { colors: 16 }, null, mkIo(1e9));
  assert.ok(ok.colors >= 1);
});

await test('Add Channel shares one blank plane', async () => {
  const hv = view({ w: 4, h: 4, nC: 2, nZ: 4, nT: 3, hyper: true });
  const r = await R.get('stkAddSlice').run(hv, { add: 'channel' }, null, mkIo(1e9));
  const res = Array.isArray(r) ? r[0] : r;
  const ch = res.channels[1];
  assert.equal(ch.planes.length, 12);
  for (const p of ch.planes) { assert.equal(p, ch.planes[0]); assert.ok(p.every((v) => v === 0)); }
});

await test('Image Calculator declares every output plane of a stack', () => {
  const spec = R.get('imageCalculator');
  const info = { width: 10, height: 10, bitDepth: 8, channels: 1, nZ: 5, nT: 2, docs: [] };
  assert.equal(spec.scratchBytes(info, { op: 'add', slices: 'all', channel1: 0, channel2: 0 }), 10 * 10 * 10 + 320);
  assert.equal(spec.scratchBytes(info, { op: 'add', channel1: 0, channel2: 0 }), 10 * 10 + 320);
});

await test('Image Calculator reserves each output plane', async () => {
  const a = view({ id: 'a', w: 64, h: 64, n: 8 }), b = view({ id: 'b', w: 64, h: 64, n: 8 });
  const io = mkIo(2 * 64 * 64, { docIds: ['a', 'b'], readDoc: (id) => (id === 'a' ? a : b) });
  await rejects(R.get('imageCalculator').run(a, { op: 'add', slices: 'all', channel1: 0, channel2: 0 }, null, io), 'IJ_OVER_BUDGET');
});

await test('Bin and Scale of a stack tick within a channel and can be cancelled', async () => {
  const v = view({ w: 8, h: 8, n: 3, fill: true });
  const p = { xshrink: 2, yshrink: 2, method: 'average', disp: [{ invert: false, min: 0, max: 255 }] };
  const io = mkIo(1e9);
  await R.get('bin').run(v, p, null, io);
  assert.ok(io.tickCount >= 3);
  for (let i = 1; i < io.ticks.length; i++) assert.ok(io.ticks[i] >= io.ticks[i - 1] - 1e-12);
  const io2 = mkIo(1e9, { cancelAfterTick: 2 });
  await rejects(R.get('bin').run(v, p, null, io2), 'IJ_CANCELLED');
  const io3 = mkIo(1e9, { cancelAfterTick: 2 });
  await rejects(R.get('scaleNew').run(v, { xscale: 0.5, yscale: 0.5, width: 4, height: 4, stack: true, interpolation: 'bilinear' }, null, io3), 'IJ_CANCELLED');
});

await test('Bin declares the median scratch only for the median', () => {
  const spec = R.get('bin');
  const info = { width: 64, height: 64, bitDepth: 8, channels: 1, nZ: 1, nT: 1 };
  const avg = spec.scratchBytes(info, { xshrink: 4, yshrink: 4, method: 'average' });
  assert.equal(spec.scratchBytes(info, { xshrink: 4, yshrink: 4, method: 'median' }) - avg, 4 * 4 * 4);
});

await test('Bin allocates no n-sized Float32Array for average', async () => {
  const v = view({ w: 64, h: 64, n: 1, fill: true });
  const realF32 = vm.runInContext('Float32Array', ctx);
  let big = 0;
  ctx.__spy = new Proxy(realF32, { construct(t, args) { if (args[0] === 64) big++; return Reflect.construct(t, args); } });
  vm.runInContext('Float32Array = __spy', ctx);
  try { await R.get('bin').run(v, { xshrink: 8, yshrink: 8, method: 'average', disp: [{ invert: false, min: 0, max: 255 }] }, null, mkIo(1e9)); }
  finally { ctx.__real = realF32; vm.runInContext('Float32Array = __real', ctx); }
  assert.equal(big, 0);
});

console.log('test_audit_s2_w1_stk: ' + n + ' passed');
