// PF-adjust: Window/Level (+ the Brightness/Contrast arithmetic), Color Balance, Color Threshold and Edit LUT against the real ImageJ 1.54p
// (tests/fixtures/ij-pf/adjust, from tools/ij_fixtures/pf/run_adjust.sh: the three windows of the jar driven through their listeners).
//
//   ca_arith.json        ContrastAdjuster: slider range, slider positions, min / max after every slider move, Auto, Reset, labels
//   rgb_balance.json     ColorProcessor.setMinAndMax(min, max, channels): the pixels of every colour choice
//   color_threshold.json ColorThresholder: bands, histograms, automatic ranges, the filtered picture of every mode, Sample, Select, Macro text
//   lut_editor.json      LUT_Editor's ColorPanel: ramps, Invert, Set… (three scalings), Cancel
//
// Run: node tests/js/test_ij_pf_adjust.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';
import { boot, until, EN } from './ij_harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'ij-pf', 'adjust');
const load = (f) => JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));

const sandbox = { console, setTimeout, clearTimeout, MessageChannel, performance, TextEncoder, TextDecoder, Blob, queueMicrotask, navigator: {} };
sandbox.self = sandbox;
vm.createContext(sandbox);
const run = (f) => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), sandbox, { filename: f });
for (const f of ['ij-core.js', 'ij-analysis.js', 'ij-proc-shared.js', 'ij-engine.js', 'ij-proc-enh.js', 'ij-proc-thr.js']) run(f);
vm.runInContext(fs.readFileSync(path.join(DIR, 'ij-app.js'), 'utf8') + '\n;globalThis.__IJApp = IJApp;', sandbox, { filename: 'ij-app.js' });
const IJApp = sandbox.__IJApp;
const CH = IJApp.bcMath.ij;

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL ' + name); throw e; }
}
function decode(d, kind) {
  if (Array.isArray(d)) return Float64Array.from(d, (v) => (v === null ? NaN : v));
  const b = Buffer.from(d.b64, 'base64');
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  return d.dtype === 'u8' ? new Uint8Array(ab) : d.dtype === 'u16' ? new Uint16Array(ab) : new Float32Array(ab);
}
const arr = (a) => Array.from(a);

// ── ContrastAdjuster arithmetic ───────────────────────────────────────────────────────────────────────────────
await test('ContrastAdjuster: slider range, slider positions, min / max after every move, labels (B&C and W&L), against the jar', () => {
  const fx = load('ca_arith.json');
  let steps = 0;
  for (const c of fx.cases) {
    const data = decode(c.data);
    let lo = Infinity, hi = -Infinity;
    for (const v of data) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const def = c.bitDepth === 8 ? { min: 0, max: 255 } : { min: lo, max: hi };
    for (const mode of ['bc', 'wl']) {
      const states = c.modes[mode];
      let f = { min: def.min, max: def.max };
      let R = CH.sliderRange(def, f.min, f.max);
      assert.equal(states[0].sliderRange, R, `${c.name} ${mode}: slider range`);
      assert.equal(states[0].brightness, CH.brightnessPos(R, def, f.min, f.max), `${c.name}: brightness slider at setup`);
      assert.equal(states[0].contrast, CH.contrastPos(R, def, f.min, f.max), `${c.name}: contrast slider at setup`);
      let autoThr = 0;
      for (let k = 1; k < states.length; k++) {
        const st = states[k], m = /^(\w+)(?:=(\d+))?$/.exec(st.step);
        const kind = m[1], v = m[2] === undefined ? null : Number(m[2]);
        if (kind === 'reset') { f = { min: def.min, max: def.max }; autoThr = 0; }
        else if (kind === 'auto') {
          const h = sandbox.IJOps.histogram({ bitDepth: c.bitDepth, width: 16, height: 16, data: c.bitDepth === 32 ? Float32Array.from(data) : data }, null, {});
          let n = 0; for (const x of h.counts) n += x;
          const r = sandbox.IJOps.autoContrast(h.counts, n, autoThr, { histMin: h.min, binWidth: h.binWidth || 1, dataMin: h.min, dataMax: h.max });
          if (r.reset) { f = { min: def.min, max: def.max }; autoThr = 0; } else { f = { min: r.min, max: r.max }; autoThr = r.nextAutoThreshold; }
        } else f = CH.adjust(R, def, f, kind, v);
        assert.ok(Math.abs(f.min - st.min) < 1e-9 * Math.max(1, Math.abs(st.min)), `${c.name} ${mode} ${st.step}: min ${f.min} vs ${st.min}`);
        assert.ok(Math.abs(f.max - st.max) < 1e-9 * Math.max(1, Math.abs(st.max)), `${c.name} ${mode} ${st.step}: max ${f.max} vs ${st.max}`);
        // the display range of an 8 / 16-bit image is the rounded copy
        const disp = (x) => (c.bitDepth === 32 ? Math.fround(x) : Math.round(x) + 0);
        assert.equal(disp(f.min), st.displayMin, `${c.name} ${st.step}: display min`);
        steps++;
      }
    }
  }
  assert.ok(steps > 500, 'many steps compared: ' + steps);
});

// ── Color Balance ─────────────────────────────────────────────────────────────────────────────────────────────
await test('Color Balance: the table of ColorProcessor.setMinAndMax(min, max, channels) on every colour choice, bit-identical', () => {
  const fx = load('rgb_balance.json');
  const planes = ['r', 'g', 'b'].map((k) => decode(fx.input[k]));
  for (const c of fx.cases) {
    const lut = sandbox.IJAdjust.balanceTable(c.min, c.max);
    const on = sandbox.IJAdjust.balancePlanes(c.channels);
    const want = ['r', 'g', 'b'].map((k) => decode(c.output[k]));
    for (let p = 0; p < 3; p++) {
      for (let i = 0; i < planes[p].length; i++) {
        const got = on[p] && !(c.max < c.min) ? lut[planes[p][i]] : planes[p][i];
        if (got !== want[p][i]) assert.fail(`channels ${c.channels} ${c.min}..${c.max} plane ${p} pixel ${i}: ${got} != ${want[p][i]}`);
      }
    }
  }
});

// ── Edit LUT ──────────────────────────────────────────────────────────────────────────────────────────────────
await test('Edit LUT: ramps, Invert, Set… (replication / interpolation / spline) and Cancel give the tables of ColorPanel, byte for byte', () => {
  const fx = load('lut_editor.json');
  const A = sandbox.IJAdjust;
  const tableOf = (name) => {
    // the starting table is the first step of the recording ("open")
    return null;
  };
  for (const run of fx.runs) {
    const steps = run.steps;
    const t0 = decode(steps[0].table);
    let s = A.lutState(t0);
    const origin = A.lutState(t0);
    assert.deepEqual(arr(A.lutTable(s)), arr(t0), 'open');
    for (let k = 0; k < run.script.length; k++) {
      const sc = run.script[k], want = steps[k + 1];
      if (sc[0] === 'ramp') {
        const [i, j, c0, c1] = [sc[1], sc[2], sc[3], sc[sc.length > 4 ? 4 : 3]];
        let a = i, b = j;
        if (a >= s.mapSize && b >= s.mapSize) { /* outside */ } else {
          if (a >= s.mapSize) a = s.mapSize - 1;
          if (b >= s.mapSize) b = s.mapSize - 1;
          if (b < 0) b = 0;
          A.lutRamp(s, a, b, a === b ? c0 : c0, a === b ? c0 : c1);
        }
      } else if (sc[0] === 'invert') A.lutInvert(s);
      else if (sc[0] === 'resize') { A.lutScale(s, sc[1], sc[2]); s.mapSize = sc[1]; s.method = sc[2]; }
      else if (sc[0] === 'cancel') { s = A.lutState(arr(A.lutTable(origin))); }
      assert.deepEqual(arr(A.lutTable(s)), arr(decode(want.table)), `${run.lut} ${want.step}`);
      assert.equal(s.mapSize, want.mapSize, `${run.lut} ${want.step}: map size`);
    }
  }
});

// ── Color Threshold ───────────────────────────────────────────────────────────────────────────────────────────
const CT = sandbox.IJColorThr;
const PLAIN = (a) => JSON.parse(JSON.stringify(a));
function ctPlanes(run) { return ['r', 'g', 'b'].map((k) => Uint8Array.from(decode(run.input[k]))); }
function ctFill(run, T, planes, bb) {
  // the op's region() for the whole picture, one colour plane after the other
  const W = run.input.width, H = run.input.height, R = sandbox.IJOpRegistry.get('colorThreshold');
  const view = { rgb: true, width: W, height: H, bitDepth: 8, channels: planes.map((d) => ({ data: d })) };
  const p = { space: T.space, ranges: T.ranges, pass: T.pass, mode: T.mode, blackBackground: bb };
  return [0, 1, 2].map((c) => R.prepare(view, c, p).region(null, { x: 0, y: 0, w: W, h: H }));
}
await test('Color Threshold: bands, automatic ranges, Pass / Stop masks, the four colours and the Macro text of every space, against the jar', () => {
  const fx = load('color_threshold.json');
  let compared = 0;
  for (const run of fx.runs.filter((r) => r.kind === 'walk')) {
    const planes = ctPlanes(run), n = planes[0].length, bb = run.blackBackground;
    const bandsOf = {};
    const bands = (sp) => (bandsOf[sp] || (bandsOf[sp] = CT.ctBands(sp, planes[0], planes[1], planes[2], n)));
    const T = { space: 0, method: 'Default', dark: true, mode: 0, ranges: [0, 255, 0, 255, 0, 255], pass: [true, true, true] };
    const auto = () => { T.ranges = CT.ctAutoRanges(T.space, T.method, T.dark, CT.ctHistograms(bands(T.space)), T.ranges); };
    auto();
    assert.deepEqual(arr(T.ranges), arr(run.steps[0].ranges), 'open: automatic ranges');
    const hists = {};
    for (const h of run.steps[run.steps.length - 1].lists) hists[h[0]] = h.slice(1);
    run.script.forEach((sc, k) => {
      const want = run.steps[k + 1], at = `${run.blackBackground} #${k} ${sc[0]} ${sc.slice(1)}`;
      if (sc[0] === 'space') { T.space = sc[1]; T.ranges = [0, 255, 0, 255, 0, 255]; T.pass = [true, true, true]; auto(); }
      else if (sc[0] === 'method') { T.method = sc[1]; auto(); }
      else if (sc[0] === 'dark') { T.dark = sc[1]; auto(); }
      else if (sc[0] === 'mode') T.mode = sc[1];
      else if (sc[0] === 'pass') T.pass = sc.slice(1);
      else if (sc[0] === 'ranges') T.ranges = sc.slice(1);
      else if (sc[0] === 'macro') { assert.equal(CT.ctMacro(T.space, T.ranges, T.pass, '1.54p'), want.text, at); compared++; return; }
      assert.deepEqual(arr(T.ranges), arr(want.ranges), at + ': ranges');
      assert.deepEqual(arr(T.pass), arr(want.pass), at + ': pass');
      if (hists[k + 1]) for (let b = 0; b < 3; b++) assert.deepEqual(arr(CT.ctHistograms(bands(T.space))[b]), arr(decode(hists[k + 1][b])), at + ': histogram ' + b);
      if (want.r !== undefined) {
        const out = ctFill(run, T, planes, bb);
        for (let c = 0; c < 3; c++) assert.deepEqual(arr(out[c]), arr(decode(want['rgb'[c]])), at + ': plane ' + c);
      }
      compared++;
    });
  }
  assert.ok(compared > 400, 'steps compared: ' + compared);
});
await test('Color Threshold: Sample (rectangle selection) sets the ranges and the Hue pass state as the jar does, Select gives the same mask', () => {
  const fx = load('color_threshold.json');
  let k = 0;
  for (const run of fx.runs.filter((r) => r.kind === 'sample' && r.roi.type === 'rect')) {
    const planes = ctPlanes(run), W = run.input.width;
    const idx = [];
    for (let y = run.roi.y; y < run.roi.y + run.roi.h; y++) for (let x = run.roi.x; x < run.roi.x + run.roi.w; x++) idx.push(y * W + x);
    const T0 = { ranges: PLAIN(run.steps[1].ranges), pass: [true, true, true] };
    // the window is at its automatic state after the space change (the recording's step 1)
    const s = CT.ctSample(run.space, planes[0], planes[1], planes[2], idx, T0.ranges, T0.pass);
    const want = run.steps[3];
    assert.deepEqual(arr(s.ranges), arr(want.ranges), `space ${run.space}: sample ranges`);
    assert.deepEqual(arr(s.pass), arr(want.pass), `space ${run.space}: sample pass`);
    const bands = CT.ctBands(run.space, planes[0], planes[1], planes[2], planes[0].length);
    const sel = run.steps[4];
    const xs = [], ys = [];
    for (let i = 0; i < planes[0].length; i++) if (CT.ctMaskAt(bands, i, s.ranges, s.pass)) { xs.push(i % W); ys.push(Math.floor(i / W)); }
    if (xs.length) assert.deepEqual([Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1], arr(sel.bounds), `space ${run.space}: selection bounds`);
    k++;
  }
  assert.equal(k, 4);
});

// ── the windows, through the real controller ──────────────────────────────────────────────────────────────────
await test('menu rows, run() table, window titles and one Contrast Adjuster at a time', async () => {
  const t = await boot({ channels: 1 });
  await t.open();
  for (const [id, menu, order, label] of [['enhWindowLevel', 'Adjust', 14, 'Window/Level…'], ['enhColorBalance', 'Adjust', 16, 'Color Balance…'], ['enhColorThreshold', 'Adjust', 25, 'Color Threshold…'], ['lutEdit', 'Color', 70, 'Edit LUT…']]) {
    const c = t.cmd(id);
    assert.ok(c, id);
    assert.deepEqual(JSON.parse(JSON.stringify(c.menu)), ['Image', menu], id);
    assert.equal(c.order, order, id + ' order');
    assert.equal(EN.cmd[id], label, id + ' label');
    assert.equal(t.isEnabled(id), true, id + ' enabled with an image');
  }
  await t.runCommand('enhWindowLevel');
  const wl = t.panel('wl');
  assert.ok(wl, 'the W&L window opens');
  const text = (n) => (n.textContent || '') + (n.children || []).map(text).join('|');
  assert.ok(text(wl).includes(EN.bc.level) && text(wl).includes(EN.bc.window), 'Level and Window sliders');
  assert.ok(!text(wl).includes(EN.bc.min), 'no Minimum / Maximum sliders in W&L');
  await t.runCommand('enhColorBalance');
  assert.ok(t.panel('balance'), 'Color Balance opens');
  assert.ok(!t.panel('wl') && !t.panel('bc'), 'a ContrastAdjuster of another kind is closed (ContrastAdjuster.run)');
  await t.runCommand('adjustBC');
  assert.ok(t.panel('bc') && !t.panel('balance'), 'B&C replaces the Color Balance window');
  await t.close();
});

await test('Color Threshold window: the preview the page draws keeps the original colours and paints only the filtered pixels (Red mode), all three planes', async () => {
  const t = await boot({ channels: 1 });
  await t.open();
  const W = 8, H = 4, n = W * H;
  const r = new Uint8Array(n), g = new Uint8Array(n), b = new Uint8Array(n);
  // left half bright green, right half dim blue on black: the automatic brightness range keeps only the bright pixels
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x < 3) { g[i] = 240; r[i] = 10; } else if (x < 5) { b[i] = 30; } }
  const api = t.IJApp.apiFor(null);
  const docId = await api.addDoc({ name: 'rgb', width: W, height: H, bitDepth: 8, rgb: true, channels: [{ data: r, name: 'Red', color: '#ff0000' }, { data: g, name: 'Green', color: '#00ff00' }, { data: b, name: 'Blue', color: '#0000ff' }] }, { placement: 'tab' });
  await until(() => t.activeId() === docId, 'rgb image on screen');
  const before = t.log.previews.length;
  await t.runCommand('enhColorThreshold');
  await until(() => t.panel('colorThreshold'), 'window');
  // the window previews once its ranges are in (a slider move sets the filtered view on)
  const sliders = []; (function walk(n2) { if (n2.tagName === 'INPUT' && n2.type === 'range') sliders.push(n2); (n2.children || []).forEach(walk); })(t.panel('colorThreshold'));
  sliders[4].value = '100'; (sliders[4].listeners.input || []).forEach((f) => f({ target: sliders[4] }));
  await until(() => t.log.previews.length > before, 'a preview arrives');
  const pv = t.log.previews[t.log.previews.length - 1];
  const planes = pv.planes || pv.channels || null;
  assert.ok(pv, 'preview payload');
  // ColorThresholder.apply (:1212-1226), Red mode: the filtered pixels (the bright green ones, x < 3) are painted red, every other pixel keeps its own colour
  const px = (c) => Array.from(pv.channels[c].data || pv.channels[c]);
  assert.deepEqual(Object.keys(pv.channels), ['0', '1', '2'], 'the three colour planes are previewed');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i2 = y * W + x, painted = x < 3;
    assert.deepEqual([px(0)[i2], px(1)[i2], px(2)[i2]], painted ? [255, 0, 0] : [r[i2], g[i2], b[i2]], `pixel ${x},${y}`);
  }
  await t.close();
});

console.log(`ok - ${passed} tests`);
