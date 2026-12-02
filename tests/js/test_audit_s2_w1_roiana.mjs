// Audit fixes of the ROI / analysis packages: profile length budget, Analyze Particles stack output budget, flat 32-bit histograms,
// IJAna.profile without IJRoiTools, Measure on a point selection, Feret on a very large hull.
// Run: node tests/js/test_audit_s2_w1_roiana.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const load = (files) => {
  const sb = { console, setTimeout, clearTimeout };
  sb.self = sb;
  vm.createContext(sb);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), sb, { filename: f });
  return sb;
};
const BASE = ['ij-core.js', 'ij-analysis.js', 'ij-proc-shared.js'];
const sb = load([...BASE, 'ij-proc-roi.js', 'ij-proc-ana.js']);
const T = sb.IJRoiTools, A = sb.IJAna;
let n = 0;
async function test(name, fn) { await fn(); n++; console.log('  ok  ' + name); }
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };
const img = (w, h, bd = 8, fill = (i) => i % 251) => {
  const C = { 8: Uint8Array, 16: Uint16Array, 32: Float32Array }[bd];
  const data = new C(w * h);
  for (let i = 0; i < data.length; i++) data[i] = fill(i);
  return { width: w, height: h, bitDepth: bd, data };
};

await test('S18-3: profiles of absurdly long lines are refused quickly', () => {
  const im = img(16, 16);
  const t0 = Date.now();
  const line = { type: 'line', x1: 0, y1: 0, x2: 1e9, y2: 0, width: 1 };
  assert.equal(code(() => T.profile(im, line)), 'IJ_ROI_TOO_COMPLEX');
  assert.equal(code(() => A.profile(im, line)), 'IJ_ROI_TOO_COMPLEX');
  assert.equal(code(() => A.profile(im, line, { interpolate: false })), 'IJ_ROI_TOO_COMPLEX');
  const poly = { type: 'polyline', points: [[0, 0], [1e7, 0]], width: 1 };
  assert.equal(code(() => T.profile(im, poly)), 'IJ_ROI_TOO_COMPLEX');
  assert.equal(code(() => A.profile(im, poly)), 'IJ_ROI_TOO_COMPLEX');
  assert.equal(code(() => A.profile(im, { type: 'line', x1: 0, y1: 0, x2: 1e9, y2: 0, width: 3 })), 'IJ_ROI_TOO_COMPLEX');
  assert.equal(code(() => T.profile(im, { type: 'line', x1: 0, y1: 0, x2: NaN, y2: 0, width: 1 })), 'IJ_ROI_TOO_COMPLEX');
  assert.equal(code(() => T.measureLine({ img: im, roi: line, keys: ['mean'], cal: null })), 'IJ_ROI_TOO_COMPLEX');
  // a stroke width in (1, 2) truncates to 1 but still takes the wide path
  assert.equal(code(() => T.profile(im, { type: 'line', x1: 0, y1: 0, x2: 4e7, y2: 0, width: 1.5 })), 'IJ_ROI_TOO_COMPLEX');
  assert.equal(code(() => A.profile(im, { type: 'line', x1: 0, y1: 0, x2: 4e7, y2: 0, width: 1.5 })), 'IJ_ROI_TOO_COMPLEX');
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(A.profile(im, { type: 'line', x1: 0, y1: 0, x2: 10, y2: 0, width: 1 }).values.length, 11);
});

await test('S18-3: rectProfile of a rectangle far taller than the image keeps its values', () => {
  const im = img(8, 6);
  const r = A.profile(im, { type: 'rect', x: 1, y: -3, w: 4, h: 8 }, {}).values;
  const exp = new Float64Array(4);
  for (let x = 0; x < 4; x++) { let s = 0, c = 0; for (let y = 0; y < 5; y++) { s += im.data[y * 8 + x + 1]; c++; } exp[x] = s / c; }
  assert.deepEqual(Array.from(r), Array.from(exp));
  const t0 = Date.now();
  // 8e9 rows: the old row loop took ~11 s, one row per image row is a handful of ms
  A.profile(im, { type: 'rect', x: 0, y: -8e9, w: 4, h: 8e9 + 3 }, {});
  assert.ok(Date.now() - t0 < 2000);
});

await test('S18-4: Analyze Particles on a stack declares and reserves every output plane', async () => {
  const spec = sb.IJOpRegistry.get('particleImage');
  const info = { width: 64, height: 64 };
  const one = spec.scratchBytes(info, { show: 'countMasks' });
  const eight = spec.scratchBytes(info, { show: 'countMasks', planes: [0, 1, 2, 3, 4, 5, 6, 7] });
  assert.equal(eight - one, 7 * 64 * 64 * 2);
  const masks1 = spec.scratchBytes(info, { show: 'masks' });
  assert.equal(spec.scratchBytes(info, { show: 'masks', planes: [0, 1, 2] }) - masks1, 2 * 64 * 64);
  const planes = Array.from({ length: 4 }, () => new Uint8Array(64 * 64));
  const view = { width: 64, height: 64, active: 0, channels: [{ data: planes[0], planes }] };
  let asked = 0;
  const io = { channel: 0, reserve(b) { asked += b; throw Object.assign(new Error('over'), { code: 'IJ_OVER_BUDGET' }); }, roiMask: () => null, check() {}, tick: async () => {} };
  await assert.rejects(spec.run(view, { show: 'countMasks', planes: [0, 1, 2, 3], opts: {} }, null, io), (e) => e.code === 'IJ_OVER_BUDGET');
  assert.equal(asked, 64 * 64 * 2);
});

await test('S18-2: a flat 32-bit histogram puts every count in bin 0', () => {
  const im = img(8, 8, 32, () => 3.5);
  const st = A.histogramStats(im, null, {});
  assert.equal(st.n, 64);
  assert.equal(st.maxCount, 64);
  const planes = [im.data, im.data, im.data];
  const h = A.stackHistogram(3, (i) => planes[i], 8, 8, 32, null, 256);
  assert.equal(h.counts[0], 192);
});

await test('S18-5: IJAna.profile of a polyline without IJRoiTools says the module is missing', () => {
  const lone = load([...BASE, 'ij-proc-ana.js']);
  const im = img(16, 16);
  const poly = { type: 'polyline', points: [[1, 1], [8, 1], [8, 8]], width: 1 };
  assert.equal(code(() => lone.IJAna.profile(im, poly)), 'IJ_MODULE_MISSING');
  const near = lone.IJAna.profile(im, poly, { interpolate: false });
  assert.ok(near.values.length > 10);
  const withT = A.profile(im, poly, { interpolate: false });
  assert.deepEqual(Array.from(near.values), Array.from(withT.values));
});

await test('S18-1: measurePoints matches IJOps.statistics for every depth and is fast', () => {
  const IJOps = sb.IJOps;
  for (const bd of [8, 16, 32]) {
    const im = img(64, 64, bd, (i) => (bd === 32 ? (i === 70 ? NaN : i === 71 ? Infinity : i * 0.37 - 5) : (i * 37) % (bd === 8 ? 256 : 65536)));
    for (const ps of [false, true]) {
      const pts = [[0.5, 0.5], [6.5, 1.5], [7.5, 1.5], [10.2, 20.7], [63.5, 63.5]];
      const cal = { pixelWidth: 0.5, pixelHeight: 0.3 };
      const rows = T.measurePoints({ img: im, roi: { type: 'point', points: pts }, cal, pointStats: ps, keys: ['area', 'mean', 'stdDev', 'mode', 'min', 'max', 'median', 'intDen', 'rawIntDen'] });
      pts.forEach((p, k) => {
        const ix = ps ? Math.floor(p[0] - 0.5) : Math.floor(p[0]), iy = ps ? Math.floor(p[1] - 0.5) : Math.floor(p[1]);
        const st = IJOps.statistics(im, { x: ix, y: iy, w: 1, h: 1, data: Uint8Array.of(1) }, { calibration: cal });
        const r = rows[k];
        const same = (a, b) => assert.ok(Object.is(a, b) || (a !== a && b !== b), `${bd} ${ps} ${k}: ${a} vs ${b}`);
        same(r.area, 0); same(r.mean, st.mean); same(r.stdDev, st.stdDev); same(r.mode, st.mode); same(r.min, st.min); same(r.max, st.max);
        same(r.median, st.median); same(r.intDen, st.area * st.mean); same(r.rawIntDen, st.mean);
      });
    }
  }
  const im = img(256, 256, 16, (i) => i % 65536);
  const pts = Array.from({ length: 200000 }, (_, i) => [(i % 256) + 0.5, ((i >> 8) % 256) + 0.5]);
  const t0 = Date.now();
  T.measurePoints({ img: im, roi: { type: 'point', points: pts }, cal: null, keys: ['mean'] });
  assert.ok(Date.now() - t0 < 5000, 'took ' + (Date.now() - t0));
});

await test('S18-6: rotating calipers give the exhaustive Feret values on large hulls', () => {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const fl = Math.fround;
  const poly = (m, cx, cy, rx, ry, jitter) => {
    const pts = [];
    for (let i = 0; i < m; i++) { const a = (2 * Math.PI * i) / m; pts.push([fl(cx + rx * Math.cos(a) * (1 + jitter * rnd())), fl(cy + ry * Math.sin(a) * (1 + jitter * rnd()))]); }
    return { type: 'polygon', points: pts };
  };
  const shapes = [poly(5000, 500, 500, 480, 480, 0), poly(8000, 500, 500, 480, 300, 0), poly(6000, 500, 500, 400, 350, 1e-5), poly(20000, 700, 700, 650, 640, 0)];
  for (const [pw, ph] of [[1, 1], [0.5, 0.3]]) for (const roi of shapes) {
    const a = T.feretValues(roi, pw, ph, 2000, 2000, undefined, 1e9);
    const b = T.feretValues(roi, pw, ph, 2000, 2000, undefined, 16);
    assert.deepEqual(JSON.parse(JSON.stringify(b)), JSON.parse(JSON.stringify(a)));
  }
  const big = poly(300000, 500, 500, 500, 250, 0);
  const t0 = Date.now();
  const f = T.feretValues(big, 1, 1, 2000, 2000);
  assert.ok(f.feret > 990 && Date.now() - t0 < 5000, 'took ' + (Date.now() - t0));
});

console.log(`${n} tests passed`);
