// Audit fixes of the second Studio wave, group W1-misc: Coloc cancellation + non-finite shuffled values, Draw of an oval far
// off the image, Tubeness kernel bounds, Bandpass display filter memory, paced single-range requests of IJTiffStream.
//
// Run: node tests/js/test_audit_s2_w1_misc.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
function load(files, extra = {}) {
  const ctx = vm.createContext({ atob, btoa, console, setTimeout, clearTimeout, TextEncoder, TextDecoder, performance, Response, ReadableStream, AbortController, DOMException, ...extra });
  ctx.self = ctx;
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
  return ctx;
}
let passed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL ' + name); throw e; } }
function lcg(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

const unhandled = [];
process.on('unhandledRejection', (e) => unhandled.push(e));

// ---------------------------------------------------------------- S19-1 / S19-2: coloc
{
  const ctx = load(['ij-core.js', 'ij-proc-shared.js', 'ij-proc-coloc.js']);
  const IJColoc = vm.runInContext('IJColoc', ctx);
  const TYPES = { 8: Uint8Array, 16: Uint16Array, 32: Float32Array };
  const P = (o) => Object.assign({ ch1: 0, ch2: 1, doc2: null, mode: 'none', t1: 0, t2: 0, excludeZero: false, denominator: 'all' }, o);
  const pair = (bd, W, H, seed) => {
    const r = lcg(seed), a = new TYPES[bd](W * H), b = new TYPES[bd](W * H);
    const top = bd === 8 ? 200 : 3000;
    for (let i = 0; i < W * H; i++) { const base = r() * top; a[i] = Math.floor(base); b[i] = bd === 32 ? base * 0.5 + r() * 50 : Math.floor(base * 0.5 + r() * 50); if (i % 7 === 0) { a[i] = 0; b[i] = 0; } }
    return { a, b };
  };
  const plain = (x) => JSON.parse(JSON.stringify(x, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : (typeof v === 'number' && !isFinite(v) ? String(v) : v))));

  await test('coloc: analyzeAsync = analyze on every mode, depth and option', async () => {
    const W = 40, H = 30;
    const cases = [];
    for (const bd of [8, 16, 32]) {
      const { a, b } = pair(bd, W, H, 11 + bd);
      const mask = { x: 3, y: 2, w: 20, h: 15, data: new Uint8Array(300).fill(1) };
      for (const params of [P({}), P({ mode: 'manual', t1: 20, t2: 10 }), P({ mode: 'costes', excludeZero: true }), P({ mode: 'costes', search: 'bisection', roundT2: true }), P({ spearman: true, kendall: true }),
        P({ mode: 'costes', denominator: 'above', costes: { psf: 3, n: 8, seed: 5 } })]) {
        cases.push({ a, b, width: W, height: H, bitDepth: bd, mask: null, params });
        cases.push({ a, b, width: W, height: H, bitDepth: bd, mask, params });
      }
    }
    for (const o of cases) {
      const s = IJColoc.analyze(o), s2 = await IJColoc.analyzeAsync(o);
      assert.deepEqual(plain(s2), plain(s));
    }
  });

  await test('coloc: a cancel during the async run rejects IJ_CANCELLED, nothing is left unhandled', async () => {
    const { a, b } = pair(16, 64, 64, 4);
    let ticks = 0;
    const hooks = { check() {}, reserve() {}, async tick() { if (++ticks > 40) throw Object.assign(new Error('c'), { code: 'IJ_CANCELLED' }); } };
    await assert.rejects(IJColoc.analyzeAsync({ a, b, width: 64, height: 64, bitDepth: 16, mask: null, params: P({ costes: { psf: 3, n: 1000, seed: 1 } }), hooks }), (e) => e.code === 'IJ_CANCELLED');
    assert.ok(ticks <= 41, 'it stopped at the first cancelled tick, not at the end of the 1000 iterations: ' + ticks);
    // the synchronous driver stops on hooks.check
    let checks = 0;
    assert.throws(() => IJColoc.analyze({ a, b, width: 64, height: 64, bitDepth: 16, mask: null, params: P({ costes: { psf: 3, n: 1000, seed: 1 } }), hooks: { check() { if (++checks > 30) throw Object.assign(new Error('c'), { code: 'IJ_CANCELLED' }); } } }), (e) => e.code === 'IJ_CANCELLED');
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(unhandled, []);
  });

  await test('coloc: the op awaits and a cancel from io.tick surfaces as one rejection', async () => {
    const spec = vm.runInContext('IJOpRegistry', ctx).get('coloc');
    const { a, b } = pair(16, 64, 64, 6);
    const v = { id: 1, name: 'd', width: 64, height: 64, bitDepth: 16, channels: [{ data: a }, { data: b }] };
    let n = 0;
    const io = { readDoc: () => v, roiMask: () => null, check() {}, transfer() {}, tick: async () => { if (++n > 10) throw Object.assign(new Error('c'), { code: 'IJ_CANCELLED' }); } };
    const pr = spec.run(v, P({ costes: { psf: 3, n: 500, seed: 2 } }), null, io);
    assert.ok(pr && typeof pr.then === 'function');
    await assert.rejects(pr, (e) => e.code === 'IJ_CANCELLED');
    assert.deepEqual(unhandled, []);
  });

  await test('coloc: a non-finite value the block shuffle moves onto a measured pixel is not measured', () => {
    const W = 36, H = 36, r = lcg(9);
    const a = new Float32Array(W * H), b = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { a[i] = r() * 100 + 1; b[i] = a[i] * 0.6 + r() * 30 + 1; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 3 || y < 3) b[y * W + x] = NaN;   // a NaN border of channel 2
    const res = IJColoc.analyze({ a, b, width: W, height: H, bitDepth: 32, mask: null, params: P({ costes: { psf: 3, n: 200, seed: 7 } }) });
    assert.equal(res.costesN, 200, 'no iteration is lost to a NaN');
    assert.ok(Number.isFinite(res.costesMean) && Number.isFinite(res.costesSd) && Number.isFinite(res.costesP));
    assert.ok(Number.isFinite(res.pearsonAll));
    // the same data without non-finite values: the statistic is the one it always was
    const b2 = b.map((v) => (v === v ? v : 5)), again = IJColoc.analyze({ a, b: b2, width: W, height: H, bitDepth: 32, mask: null, params: P({ costes: { psf: 3, n: 20, seed: 7 } }) });
    assert.equal(again.costesN, 20);
  });
}

// ---------------------------------------------------------------- S19-3: draw
await test('draw: an oval far larger than the image is refused with IJ_TOO_LARGE, a normal oval is drawn', () => {
  const ctx = load(['ij-core.js', 'ij-proc-shared.js', 'ij-proc-multi.js', 'ij-proc-geom.js', 'ij-proc-io.js', 'ij-proc-edit.js']);
  const E = ctx.IJEdit;
  const t0 = Date.now();
  assert.throws(() => E.drawRoi(new Uint8Array(64 * 64), 64, 64, 8, { type: 'oval', x: -20000, y: -20000, w: 50000, h: 50000 }, 255, 1, 1), (e) => e.code === 'IJ_TOO_LARGE');
  assert.ok(Date.now() - t0 < 5000, 'refused before any allocation (the old code built a 50000 x 50000 mask)');
  const out = E.drawRoi(new Uint8Array(64 * 64), 64, 64, 8, { type: 'oval', x: 10, y: 10, w: 30, h: 20 }, 255, 1, 1);
  assert.ok(out.some((v) => v === 255));
  const wide = E.drawRoi(new Uint8Array(64 * 64), 64, 64, 8, { type: 'oval', x: -100, y: -100, w: 300, h: 300 }, 255, 1, 1);
  assert.equal(wide.length, 64 * 64);
});

// ---------------------------------------------------------------- S16-1: tubeness
await test('tubeness: a pathological horizontal kernel is declared and refused', async () => {
  const ctx = load(['ij-core.js', 'ij-analysis.js', 'ij-proc-shared.js', 'ij-engine.js', 'ij-proc-enh.js'], { MessageChannel, queueMicrotask, Blob, navigator: {} });
  const spec = ctx.IJOpRegistry.get('tubeness');
  const info = { width: 32, height: 32, bitDepth: 8 };
  const sb = (pw) => spec.scratchBytes(info, { sigma: 2, useCalibration: true, pixelWidth: pw, pixelHeight: 1 });
  assert.ok(sb(1e-6) > sb(1) + 1e7, 'the declaration grows with 1 / pixelWidth');
  assert.ok(sb(1e-3) > sb(1));
  const view = { width: 32, height: 32, active: 0, bitDepth: 8, channels: [{ data: new Uint8Array(1024), name: 'c' }], calibration: null, provenance: {} };
  const t0 = Date.now();
  await assert.rejects(spec.run(view, { sigma: 2, useCalibration: true, pixelWidth: 1e-6, pixelHeight: 1 }, null, null), (e) => e.code === 'IJ_BAD_ARGS' || e.code === 'IJ_OVER_BUDGET');
  assert.ok(Date.now() - t0 < 5000);
});

// ---------------------------------------------------------------- S15-4: bandpass display filter
await test('bandpassFilter: the display filter equals filterLargeSmall of ones, quadrant swapped, odd selections included', async () => {
  const ctx = load(['ij-core.js', 'ij-proc-fft.js']);
  const R = ctx.IJOpRegistry, P = ctx.IJFftPkg;
  const spec = R.get('bandpassFilter');
  const io = { check() {}, tick() {}, channel: 0 };
  for (const [w, h, stripes] of [[21, 15, 0], [50, 37, 1], [33, 33, 2]]) {
    const view = { id: 'd', name: 'x', width: w, height: h, bitDepth: 8, active: 0, channels: [{ name: 'c', data: new Uint8Array(w * h) }], calibration: null, provenance: {} };
    const params = { large: 40, small: 3, stripes, tolerance: 5, autoscale: true, saturate: true };
    const out = await spec.run(view, params, null, io);
    const side = P.bandpassSide(w, h);
    const ref = new Float32Array(side * side).fill(1);
    await P.filterLargeSmall(ref, side, 2.0 * params.large / side, 2.0 * params.small / side, stripes, (100.0 - params.tolerance) / 100.0, null, { check() {}, tick() {} });
    const expect = P.swapQuadrants(ref, side, side, false);
    assert.equal(out[0].width, side);
    assert.deepEqual(Array.from(out[0].channels[0].data), Array.from(expect), `${w}x${h} stripes ${stripes}`);
  }
});

// ---------------------------------------------------------------- S19-6: paced requests
await test('IJTiffStream: single-range requests are paced per host and an abort during a wait is prompt', async () => {
  const ctx = load(['ij-proc-lib.js']);
  const S = ctx.IJTiffStream;
  const b64 = (u8) => Buffer.from(u8).toString('base64');
  const pages = 60, strips = 1, payload = 40, gap = 8;
  const offsets = [], counts = [];
  let at = 8;
  for (let p = 0; p < pages; p++) { offsets.push(at); counts.push(payload); at += payload + gap; }
  const file = new Uint8Array(at).map((_, i) => i & 255);
  const idx = {
    v: 1, dataset: '3d/demo', file: 'demo.tif', url: 'u', size: file.length, mtime: 1, bigtiff: false, littleEndian: true, width: 8, height: 8, bitsPerSample: 8, sampleFormat: 1, samplesPerPixel: 1,
    planarConfig: 1, photometric: 1, compression: 1, predictor: 1, tiled: false, rowsPerStrip: 8, pages, uniform: true, resolution: { x: 2, y: 2, unit: 1 }, imagej: null,
    strips: { perPage: strips, offsets: b64(new Uint8Array(new Float64Array(offsets).buffer)), byteCounts: b64(new Uint8Array(new Uint32Array(counts).buffer)) }
  };
  const plan = S.plan(idx);
  const stamps = [];
  const fetchImpl = async (url, init) => {
    stamps.push(Date.now());
    const spec = /bytes=(.*)/.exec(init.headers.Range)[1].split(',').map((s) => s.trim().split('-').map(Number));
    if (spec.length > 1) return new Response('', { status: 200 });   // a proxy that does not answer multipart
    const [a, b] = spec[0];
    return new Response(file.slice(a, b + 1), { status: 206, headers: { 'Content-Range': `bytes ${a}-${b}/${file.length}` } });
  };
  const entries = Array.from({ length: pages }, (_, i) => i);
  const t0 = Date.now();
  const got = [];
  await S.readPages('http://paced.example/demo.tif', plan, entries, { fetchImpl, concurrency: 2, maxRequestsPerSecond: 30, onPage: (e) => got.push(e) });
  const elapsed = Date.now() - t0;
  assert.equal(got.length, pages);
  assert.ok(stamps.length >= pages, 'one request per page on a host that refuses multipart: ' + stamps.length);
  // burst 30 at once, then 30 per second: the rest cannot arrive faster than that
  assert.ok(elapsed >= ((stamps.length - 30) / 30) * 1000 * 0.85, 'paced: ' + stamps.length + ' requests in ' + elapsed + ' ms');
  assert.ok(stamps[stamps.length - 1] - stamps[29] >= ((stamps.length - 30) / 30) * 850, 'after the burst, no faster than the rate');

  // an abort while waiting for a token rejects at once
  const ac = new AbortController();
  const slow = S.readPages('http://slow.example/demo.tif', plan, entries, { fetchImpl, concurrency: 2, maxRequestsPerSecond: 0.1, signal: ac.signal });
  setTimeout(() => ac.abort(), 150);
  const a0 = Date.now();
  await assert.rejects(slow, (e) => e && e.name === 'AbortError');
  assert.ok(Date.now() - a0 < 5000, 'the wait for a token (10 s at this rate) is abortable: ' + (Date.now() - a0));
});

await new Promise((r) => setTimeout(r, 20));
assert.deepEqual(unhandled, [], 'no unhandled rejection');
console.log(`test_audit_s2_w1_misc: ${passed} passed`);
