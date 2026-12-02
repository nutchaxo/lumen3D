// Stack ops that build a whole output stack reserve its size before allocating (IJ_OVER_BUDGET), Montage / Reslice / New Hyperstack / Insert bounds.
// Run: node tests/js/test_audit_f20_stk_budget.mjs
import assert from 'node:assert/strict';
import { loadContext } from './ij_stk_support.mjs';

const ctx = loadContext();
const R = ctx.IJOpRegistry;
const budgetIo = (budget) => {
  let used = 0;
  return {
    docIds: [], channel: null, region: null, pos: { z: 0, t: 0 },
    tick: async () => {}, check() {}, release() {}, dep: () => null,
    reserve(n) { used += n; if (used > budget) throw Object.assign(new Error('over'), { code: 'IJ_OVER_BUDGET' }); },
    get used() { return used; }
  };
};
const view = (o) => {
  const W = o.w, H = o.h, N = o.n, bd = o.bd || 8;
  const C = bd === 8 ? Uint8Array : bd === 16 ? Uint16Array : Float32Array;
  const planes = []; const blank = new C(W * H);
  for (let i = 0; i < N; i++) planes.push(blank);
  const mk = (name) => Object.freeze({ data: planes[0], planes, name, color: '#ffffff', display: { min: 0, max: 255, lut: 'Grays', invert: false } });
  const channels = o.rgb ? [mk('Red'), mk('Green'), mk('Blue')] : [mk('C1')];
  return Object.freeze({ id: 'd1', name: 'v', width: W, height: H, bitDepth: bd, rgb: !!o.rgb, nZ: N, nT: 1, hyperstack: false, channels, active: 0, z: 0, t: 0,
    calibration: o.cal || { pixelWidth: 1, pixelHeight: 1, pixelDepth: 1, unit: 'pixel' }, visible: [true], mode: 'gray', labels: null });
};
const rejects = async (p, code) => { try { await p; } catch (e) { assert.equal(e.code, code, e.message); return; } assert.fail('should have been refused with ' + code); };
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('  ok  ' + name); };

await test('hsb32 / convert / combine / 8-bit colour refuse a stack over the budget before allocating', async () => {
  const rgb = view({ w: 256, h: 256, n: 64, rgb: true });
  await rejects(R.get('stkHsb32').run(rgb, {}, null, budgetIo(8e6)), 'IJ_OVER_BUDGET');
  const g8 = view({ w: 256, h: 256, n: 64 });
  await rejects(R.get('stkConvert').run(g8, { bitDepth: 32, ranges: [{ min: 0, max: 255 }] }, null, budgetIo(8e6)), 'IJ_OVER_BUDGET');
  const io = budgetIo(8e6); io.docIds = ['d1', 'd2'];
  await rejects(R.get('stkRgbColor').run(g8, {}, null, budgetIo(8e6)), 'IJ_OVER_BUDGET');
});

await test('a fitting conversion is not refused', async () => {
  const g8 = view({ w: 16, h: 16, n: 4 });
  const io = budgetIo(1e6);
  await R.get('stkConvert').run(g8, { bitDepth: 16, ranges: [{ min: 0, max: 255 }] }, null, io);
  assert.equal(io.used, 4 * 16 * 16 * 2);
});

await test('Make Montage: the border counts in the estimate and an oversized montage is refused', async () => {
  const spec = R.get('stkMontage');
  const info = { width: 256, height: 256, channels: 1, bitDepth: 16 };
  const p = { columns: 2, rows: 2, scale: 1, border: 30000 };
  assert.ok(spec.scratchBytes(info, p) > 5e9);
  assert.ok(spec.scratchBytes(info, Object.assign({}, p, { border: 0 })) < 3e6);
  await rejects(spec.run(view({ w: 256, h: 256, n: 3, bd: 16 }), Object.assign({ first: 1, last: 3, inc: 1 }, p), null, budgetIo(1e12)), 'IJ_PICTURE_TOO_LARGE');
});

await test('Reslice: a fine output spacing is refused, a huge slice count is invalid', async () => {
  const spec = R.get('stkReslice');
  const v = view({ w: 512, h: 512, n: 32, cal: { pixelWidth: 0.5, pixelHeight: 0.5, pixelDepth: 1, unit: 'um' } });
  await rejects(spec.run(v, { output: 0.001, avoid: false }, null, budgetIo(64e6)), 'IJ_OVER_BUDGET');
  assert.throws(() => spec.validate({ output: 1, sliceCount: 1e9 }), (e) => e.code === 'IJ_BAD_ARGS');
  spec.validate({ output: 1, sliceCount: 5 });
});

await test('New Hyperstack: refused before any allocation', async () => {
  const cmd = ctx.IJOpRegistry.getCommand('stk.newHyperstack');
  const E = { reserve(b) { if (b > 1e9) throw Object.assign(new Error('over'), { code: 'IJ_OVER_BUDGET' }); }, check() {}, createDoc() { return 'doc'; } };
  const base = { type: '8', width: 512, height: 512, slices: 1000, frames: 100, label: true };
  await rejects(cmd.handler(Object.assign({ channels: 3 }, base), E), 'IJ_OVER_BUDGET');
  await rejects(cmd.handler(Object.assign({ channels: 100 }, base, { slices: 2, frames: 2 }), E), 'IJ_BAD_ARGS');
  assert.equal(await cmd.handler({ type: '8', width: 4, height: 4, channels: 3, slices: 4, frames: 5, label: true }, E), 'doc');
});

await test('Insert: a source clipped away yields nothing, copies reserve first', async () => {
  const d = view({ w: 8, h: 8, n: 3 }), s = view({ w: 4, h: 4, n: 1 });
  assert.equal((await ctx.IJStk.insertPlanes(d, s, 20, 0)).length, 0);
  assert.equal((await ctx.IJStk.insertPlanes(d, s, 0, 0)).length, 3);
  await assert.rejects(ctx.IJStk.insertPlanes(d, s, 0, 0, { reserve() { throw Object.assign(new Error('o'), { code: 'IJ_OVER_BUDGET' }); }, check() {}, async tick() {} }), (e) => e.code === 'IJ_OVER_BUDGET');
});

console.log('test_audit_f20_stk_budget: ' + n + ' passed');
