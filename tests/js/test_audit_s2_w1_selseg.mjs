// Audit fixes of the selection and segmentation packages: Fit Spline / straightening point caps, the straighten reservation from the
// real point count, and cancellation points inside Find Maxima's maxima clean-up.
// Run: node tests/js/test_audit_s2_w1_selseg.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const sb = { console, setTimeout, clearTimeout };
sb.self = sb;
vm.createContext(sb);
for (const f of ['ij-core.js', 'ij-analysis.js', 'ij-proc-shared.js', 'ij-proc-roi.js', 'ij-proc-sel.js', 'ij-proc-seg.js']) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), sb, { filename: f });
const S = sb.IJSelOps, IJSeg = sb.IJSeg;
let n = 0;
async function test(name, fn) { await fn(); n++; console.log('  ok  ' + name); }
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };

await test('Fit Spline of a huge polygon is refused before any allocation', () => {
  const poly = { type: 'polygon', points: [[0, 0], [1e9, 0], [1e9, 1e9], [0, 1e9]] };
  const t0 = Date.now();
  assert.equal(code(() => S.fitSpline(poly)), 'IJ_ROI_TOO_COMPLEX');
  assert.ok(Date.now() - t0 < 2000);
});

await test('straightening a line 1e9 px long is refused before the spline is built', () => {
  const line = { type: 'polyline', points: [[0, 5], [1e9, 5]], width: 1 };
  const t0 = Date.now();
  assert.equal(code(() => S.straightenPlanes({ width: 10, height: 10, bitDepth: 8, channels: [{ data: new Uint8Array(100) }] }, line, 3)), 'IJ_ROI_TOO_COMPLEX');
  assert.ok(Date.now() - t0 < 2000, 'refused before the spline: ' + (Date.now() - t0) + ' ms');
});

await test('straighten reserves the real point count x width x 4 x channels (+ the converted copy)', () => {
  const W = 40, H = 30, C = 2;
  const view = { width: W, height: H, bitDepth: 16, channels: Array.from({ length: C }, () => ({ data: new Uint16Array(W * H) })) };
  const roi = { type: 'polyline', points: [[3, 5], [30, 20], [35, 4]], width: 4 };
  const got = [];
  const res = S.straightenPlanes(view, roi, 6, { reserve: (b) => got.push(b) });
  const len = res.width;
  assert.deepEqual(got, [len * 6 * 4 * C + len * 6 * 2 * C]);
  const one = [];
  S.straightenPlanes({ width: W, height: H, bitDepth: 8, channels: [{ data: new Uint8Array(W * H) }] }, roi, 6, { reserve: (b) => one.push(b) });
  assert.deepEqual(one, [len * 6 * 4]);
});

await test('a reserve that refuses stops straighten before any plane is built', () => {
  const view = { width: 20, height: 20, bitDepth: 8, get channels() { throw new Error('unexpected'); } };
  const roi = { type: 'polyline', points: [[1, 1], [15, 15]], width: 1 };
  let built = false;
  const v = { width: 20, height: 20, bitDepth: 8, channels: [{ get data() { built = true; return new Uint8Array(400); } }] };
  const e = (() => { try { S.straightenPlanes(v, roi, 3, { reserve: () => { const x = new Error('over'); x.code = 'IJ_OVER_BUDGET'; throw x; } }); } catch (x) { return x; } })();
  assert.equal(e.code, 'IJ_OVER_BUDGET');
  assert.equal(built, false);
  void view;
});

await test('cleanupMaxima yields inside a flood: cancel lands within a bounded number of ticks', async () => {
  // a flat field with a tall peak and a few small bumps: the list holds 21 maxima (far below 1024), and each eliminated bump floods the
  // plateau down to the lowest level, rescanning its list at every level
  const w = 700, h = 700, px = new Uint8Array(w * h).fill(100);
  for (let k = 0; k < 20; k++) px[(20 + k * 30) * w + 20 + k * 31] = 104;
  px[600 * w + 600] = 255;
  const opts = { tolerance: 10, strict: false, excludeOnEdges: false, outputType: IJSeg.SEGMENTED, threshold: IJSeg.NO_THRESHOLD, roi: null, mask: null, contains: null };
  let ticks = 0, sameMax = 0;
  await IJSeg.findMaxima({ data: px, width: w, height: h }, opts, { tick: async (f) => { if (new Error().stack.includes('cleanupMaxima')) { ticks++; if (f < 1) sameMax++; } }, check() {} });
  assert.ok(sameMax > 0, 'no yield before the last maximum (' + ticks + ' clean-up ticks)');
  let seen = 0;
  const cancel = { tick: async () => { if (new Error().stack.includes('cleanupMaxima') && ++seen >= 3) { const e = new Error('c'); e.code = 'IJ_CANCELLED'; throw e; } }, check() {} };
  await assert.rejects(IJSeg.findMaxima({ data: px, width: w, height: h }, opts, cancel), (e) => e.code === 'IJ_CANCELLED');
  assert.equal(seen, 3);
});

console.log('test_audit_s2_w1_selseg: ' + n + ' ok');
