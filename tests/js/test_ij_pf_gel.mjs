// PF lane "gel": Analyze > Gels (Select First / Next Lane, Plot Lanes, Re-plot, Label Peaks, Reset, Options), Analyze Line Graph, Surface Plot,
// Plot XY Profile and Magic Montage Tools against the goldens of the real ImageJ 1.54p jar (tests/fixtures/ij-pf/gel, tools/ij_fixtures/pf/run_gel.sh).
//
// Text: the browser draws the glyphs of a plot, Java draws its own; the pixels of a drawn string are therefore not compared (the box of the
// string is masked in the golden and in the result, everything around it is compared pixel for pixel).
//
// Run: node tests/js/test_ij_pf_gel.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'ij-pf', 'gel');
if (!fs.existsSync(FIX)) { console.log('SKIP the gel goldens are not generated (tools/ij_fixtures/pf/run_gel.sh)'); process.exit(0); }
const fixture = (n) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(FIX, n + '.json.gz'))).toString('utf8'));
const decode = (d, bitDepth) => {
  if (Array.isArray(d)) {
    const a = Float64Array.from(d, (v) => (v === null ? NaN : v));
    return bitDepth === 8 ? Uint8Array.from(a) : bitDepth === 16 ? Uint16Array.from(a) : Float32Array.from(a);
  }
  const b = Buffer.from(d.b64, 'base64');
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  return d.dtype === 'u8' ? new Uint8Array(ab) : d.dtype === 'u16' ? new Uint16Array(ab) : new Float32Array(ab);
};
const ctx = vm.createContext({ console, setTimeout, clearTimeout, MessageChannel, performance, TextEncoder, TextDecoder, Blob, queueMicrotask, navigator: {} });
ctx.self = ctx;
for (const f of ['ij-core.js', 'ij-analysis.js', 'ij-proc-shared.js', 'ij-proc-roi.js', 'ij-proc-geom.js', 'ij-proc-ana.js']) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
const A = ctx.IJAna;
assert.ok(A && A.gelPlot, 'IJAna.gelPlot is attached');

let passed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL ' + name); throw e; } }

/** The pixels of `got` against `want`, the boxes of drawn strings ({x, y, w, h}) left out. */
function samePixels(got, want, W, H, masks, what) {
  assert.equal(got.length, want.length, what + ': size');
  let bad = 0, first = null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (masks.some((m) => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h)) continue;
    if (got[y * W + x] !== want[y * W + x]) { bad++; if (!first) first = `(${x},${y}) ${got[y * W + x]} != ${want[y * W + x]}`; }
  }
  assert.equal(bad, 0, `${what}: ${bad} pixels differ, first ${first}`);
}

const FONTS = fixture('fontmetrics').fonts;
const javaWidth = (size, text) => { let w = 0; for (const ch of text) w += FONTS['size' + size].widths[ch.charCodeAt(0) - 32]; return w; };

await test('font metrics: widths and heights of SansSerif 9 / 12 / 14 are the jars', () => {
  for (const size of [9, 12, 14]) {
    for (let c = 32; c < 127; c++) assert.equal(A.stringWidth(String.fromCharCode(c), size), FONTS['size' + size].widths[c - 32], `width of '${String.fromCharCode(c)}' at ${size}`);
    assert.equal(A.fontHeight(size), FONTS['size' + size].height, 'height ' + size);
  }
});

const CASES = fs.readdirSync(FIX).filter((f) => f.endsWith('.json.gz')).map((f) => f.replace(/\.json\.gz$/, '')).filter((n) => /^(vertical|horizontal)_/.test(n));

function gelParams(fx) {
  const steps = fx.steps.filter((s) => s.w !== undefined);
  const vertical = fx.plot.isVertical;
  const first = steps[0];
  return {
    vertical, firstRect: { x: first.x, y: first.y, w: first.w, h: first.h }, lanes: steps.map((s) => (vertical ? s.x : s.y)),
    uncalibratedOD: fx.options.uncalibratedOD, invertPeaks: fx.options.invert, vscale: fx.options.vertical, hscale: fx.options.horizontal,
    title: fx.title, screenWidth: fx.screenWidth
  };
}

for (const name of CASES) {
  await test('gelPlot ' + name, () => {
    const fx = fixture(name);
    assert.ok(!fx.error, fx.error);
    const input = fx.input, data = decode(input.data, input.bitDepth);
    // a fresh image has the display range of its data (ImageJ's resetMinAndMax)
    let mn = Infinity, mx = -Infinity;
    for (const v of data) { if (v < mn) mn = v; if (v > mx) mx = v; }
    const p = gelParams(fx);
    const res = A.gelPlot(data, input.width, input.height, input.bitDepth, { min: mn, max: mx }, p);
    const want = fx.plot;
    assert.equal(res.width, want.width, 'plot width');
    assert.equal(res.height, want.height, 'plot height');
    assert.equal(res.plotHeight, want.plotHeight, 'plot height of a lane');
    assert.equal(fx.plot.saveNLanes, p.lanes.length);
    const drawn = fx.title + '; ' + (p.uncalibratedOD ? 'Uncalibrated OD' : 'Uncalibrated');
    const text = { x: 5, y: 0, w: javaWidth(12, drawn), h: 17 };
    samePixels(res.data, decode(want.data, 8), res.width, res.height, [text], name);
  });
}

for (const name of CASES.filter((n) => fixture(n).lines)) {
  await test('gel lines, peak areas and Label Peaks ' + name, () => {
    const fx = fixture(name);
    const W = fx.plot.width, H = fx.plot.height;
    // the operator's straight lines are drawn into the plot (PlotsCanvas.mouseReleased: Line.drawPixels)
    assert.equal(fx.replotEqual, true, 'Re-plot Lanes gives the same plot');
    let px = decode(fx.plot.data, 8);
    for (const [x1, y1, x2, y2] of fx.lines) px = A.gelDrawLine(px, W, H, { x1, y1, x2, y2 });
    samePixels(px, decode(fx.afterLines.data, 8), W, H, [], name + ' after the lines');
    // the measured peaks: area = pixelCount + perimeter/2 (calibration 1)
    const entries = fx.measured.map((m) => ({ measured: m.area, rect: { x: m.bounds[0], y: m.bounds[1], w: m.bounds[2], h: m.bounds[3] } }));
    const percent = fx.options.label;
    const res = A.gelLabel(px, W, H, { entries, percent, plotHeight: fx.plot.plotHeight });
    samePixels(res.data, decode(fx.labelled.data, 8), W, H, res.labels.map((l) => ({ x: l.x, y: l.y - l.h, w: l.w, h: l.h })), name + ' labelled');
    // the percentages of the Results table
    const total = entries.reduce((a, e) => a + e.measured, 0);
    fx.percentTable.forEach((row, i) => { assert.equal(row[0], entries[i].measured); assert.ok(Math.abs(row[1] - (entries[i].measured / total) * 100) < 1e-12, 'percent ' + i); });
    assert.equal(JSON.stringify(res.labels.map((l) => l.s)), JSON.stringify(entries.map((e) => (percent ? A.d2s((e.measured / total) * 100, 2) : A.d2s(e.measured, 0)))));
  });
}

const LINES = fs.readdirSync(FIX).filter((f) => /^line_.*\.json\.gz$/.test(f)).map((f) => f.replace(/\.json\.gz$/, ''));
for (const name of LINES) {
  await test('Analyze Line Graph ' + name, () => {
    const fx = fixture(name);
    assert.ok(!fx.error, fx.error);
    const W = fx.input.width, H = fx.input.height, d = decode(fx.input.data, fx.input.bitDepth);
    const r = fx.roi;
    let rect = { x: 0, y: 0, w: W, h: H }, inside = () => true;
    if (r) {
      rect = { x: r.x, y: r.y, w: r.w, h: r.h };
      if (r.mask) { const m = decode(r.mask.data, 8); inside = (x, y) => m[(y - r.mask.y) * r.mask.w + (x - r.mask.x)] !== 0; }
    }
    let lo, hi;
    if (fx.minThreshold !== null) { lo = fx.minThreshold; hi = fx.maxThreshold; }
    else { const mid = 0.5 * (fx.displayMin + fx.displayMax); lo = fx.invertedLut ? mid : -3.4028234663852886e38; hi = fx.invertedLut ? 3.4028234663852886e38 : mid; }
    const c = fx.cal;
    const cal = { pixelWidth: c.pixelWidth, pixelHeight: c.pixelHeight, xOrigin: c.xOrigin, yOrigin: c.yOrigin, invertY: c.invertY, scaled: c.pixelWidth !== 1 || c.pixelHeight !== 1 || c.unit !== 'pixel' };
    const res = A.lineGraph((x, y) => d[y * W + x], inside, rect, H, { lo, hi }, cal);
    assert.ok(res, 'a result');
    const cols = fx.columns;
    assert.equal(1 + res.curves.length, cols.length, 'the number of data sets: X0 + one Y per curve');
    const x0 = cols.find((q) => q.name === 'X0').values;
    assert.equal(res.x.length, x0.length, 'x length');
    for (let i = 0; i < x0.length; i++) assert.ok(Object.is(Math.fround(x0[i]), res.x[i]) || x0[i] === res.x[i], `x[${i}] ${res.x[i]} != ${x0[i]}`);
    res.curves.forEach((cv, k) => {
      const want = cols.find((q) => q.name === 'Y' + k).values;
      // the table pads a shorter curve with empty cells
      assert.ok(cv.length <= want.length && want.slice(cv.length).every((v) => v === null), 'curve ' + k + ' length');
      for (let i = 0; i < cv.length; i++) assert.ok((cv[i] !== cv[i] && want[i] === null) || Math.fround(want[i]) === cv[i], `curve ${k}[${i}]: ${cv[i]} != ${want[i]}`);
    });
  });
}

const SURF = fs.readdirSync(FIX).filter((f) => /^surface_.*\.json\.gz$/.test(f) && f !== 'surface_stack.json.gz').map((f) => f.replace(/\.json\.gz$/, ''));
const flagsOf = (opts) => { const m = {}; for (const w of opts.split(/\s+/)) { const [k, v] = w.split('='); m[k] = v === undefined ? true : v; } return m; };
async function runSurface(fx) {
  const W = fx.input.width, H = fx.input.height, bd = fx.input.bitDepth, d = decode(fx.input.data, bd);
  const f = flagsOf(fx.options);
  const display = { min: fx.displayMin, max: fx.displayMax, lut: fx.lutName || 'Grays', invert: !!fx.invertedLut };
  const view = { width: W, height: H, bitDepth: bd, active: 0, channels: [{ data: d, planes: [d], display }] };
  const roi = fx.roi ? { type: 'rect', x: fx.roi.x, y: fx.roi.y, w: fx.roi.w, h: fx.roi.h } : null;
  const io = { channel: 0, check() {}, async tick() {}, roiMask: (r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, data: new Uint8Array(r.w * r.h).fill(1) }) };
  const params = { polygon: Number(f.polygon), wireframe: !!f.draw_wireframe, shade: !!f.shade, axis: !!f.draw_axis, whiteBackground: !!f.source, blackFill: !!f.fill,
    oneToOne: !!f.one, smooth: !!f.smooth, invertedLut: !!fx.invertedLut, calibration: fx.cal };
  const out = await ctx.IJOpRegistry.get('surfacePlot').run(view, params, roi, io);
  return out[0];
}
for (const name of SURF) {
  await test('Surface Plot ' + name, async () => {
    const fx = fixture(name);
    assert.ok(!fx.error, fx.error);
    if (name.includes('fire')) fx.lutName = 'Fire';
    if (name === 'surface_axis_calibrated') fx.cal = { pixelWidth: 0.5, pixelHeight: 0.5, unit: 'um', valueUnit: 'Gray Value' };
    const res = await runSurface(fx);
    const want = fx.plot;
    assert.equal(res.width, want.width, 'plot width');
    assert.equal(res.height, want.height, 'plot height');
    let diff = 0, got;
    if (want.bitDepth === 24) {
      // a colour LUT with Draw Axis: the jar's plot is 24-bit, the op's an RGB document of three planes
      assert.equal(res.rgb, true, 'an RGB plot');
      assert.equal(res.channels.length, 3);
      got = res.channels[0].data;
      want.planes.forEach((pl, k) => { const w = decode(pl, 8), g = res.channels[k].data; for (let i = 0; i < g.length; i++) if (g[i] !== w[i]) diff++; });
    } else {
      got = res.channels[0].data;
      const wantPx = decode(want.data, 8);
      for (let i = 0; i < got.length; i++) if (got[i] !== wantPx[i]) diff++;
      // the table the plot is shown with: the op hands IJLuts a name (or an interleaved table), never a planar one
      const d = res.channels[0].display;
      const il = ctx.IJLuts.get(d.lut);
      const tab = Array.from(il);
      if (d.invert) for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) tab[3 * i + k] = il[3 * (255 - i) + k];
      for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) assert.equal(tab[3 * i + k], want.lut[256 * k + i], `plot LUT entry ${i} channel ${k}`);
    }
    const axis = fx.options.includes('draw_axis');
    // the glyphs of the axis labels are the browser's: everything else must be the jar's pixel
    const allowed = axis ? 0.01 * got.length * (want.bitDepth === 24 ? 3 : 1) : 0;
    if (axis && process.env.PF_VERBOSE) console.log('      axis pixels differing:', diff, 'of', got.length);
    assert.ok(diff <= allowed, `${diff} of ${got.length} pixels differ`);
  });
}

// ═════════════ through the real controller and engine (tests/js/ij_harness.mjs) ═════════════
const { boot, EN: ENL, until } = await import('./ij_harness.mjs');
const imageOfFx = (o, name) => ({ name, width: o.width, height: o.height, bitDepth: o.bitDepth, channels: [{ data: decode(o.data, o.bitDepth), name: 'C', color: '#ffffff' }] });
async function fresh() { const t = await boot({ channels: 2 }); await t.open(); return t; }
const same = (got, want, what) => { assert.equal(got.length, want.length, what + ': length'); for (let i = 0; i < got.length; i++) if (got[i] !== want[i]) assert.fail(`${what}: value ${i}: ${got[i]} != ${want[i]}`); };
const docNamed = async (t, prefix) => (await t.docs()).filter((d) => d.name.startsWith(prefix));

await test('the commands: menu path, English label, the four languages, enabled with an image', async () => {
  const t = await fresh();
  const want = {
    gelFirstLane: ['Analyze/Gels', 'Select First Lane'], gelNextLane: ['Analyze/Gels', 'Select Next Lane'], gelPlotLanes: ['Analyze/Gels', 'Plot Lanes'], gelReplotLanes: ['Analyze/Gels', 'Re-plot Lanes'],
    gelLabelPeaks: ['Analyze/Gels', 'Label Peaks'], gelReset: ['Analyze/Gels', 'Reset'], gelOptions: ['Analyze/Gels', 'Gel Analyzer Options...'], anaLineGraph: ['Analyze/Tools', 'Analyze Line Graph'],
    anaSurfacePlot: ['Analyze', 'Surface Plot...'], anaPlotXY: ['Image/Stacks/Tools', 'Plot XY Profile'], magicMontage: ['Image/Stacks/Tools', 'Magic Montage Tools']
  };
  for (const [id, [menu, label]] of Object.entries(want)) {
    const c = t.shell.opts.commands.find((x) => x.id === id);
    assert.ok(c, id + ' is registered');
    assert.equal(c.menu.join('/'), menu, id + ' menu');
    assert.equal(ENL.cmd[id], label, id + ' label');
    for (const l of ['fr', 'es', 'nl']) assert.equal(typeof JSON.parse(fs.readFileSync(path.join(DIR, 'lang', l + '.json'), 'utf8')).cmd[id], 'string', l + ' ' + id);
  }
  assert.equal(ENL.menu.Gels, 'Gels');
  t.close();
});

await test('Select First Lane / Next Lane / Plot Lanes / Re-plot Lanes / Reset: the plot is the jar\'s, the messages are ImageJ\'s', async () => {
  const fx = fixture('vertical_default');
  const t = await fresh();
  const api = t.api('ana');
  const gel = await api.addDoc(imageOfFx(fx.input, fx.title), { placement: 'tab' });
  // no selection: "Rectangular selection required."; Plot Lanes / Select Next Lane before the first lane: the other message
  let errs = await t.runCommand('gelFirstLane', undefined, { expectError: true });
  assert.ok(errs.length === 1 && /Rectangular selection required\./.test(errs[0].message), 'first lane without a selection');
  const s0 = fx.steps[0];
  api.setRoi({ type: 'rect', x: s0.x, y: s0.y, w: s0.w, h: s0.h });
  errs = await t.runCommand('gelNextLane', undefined, { expectError: true });
  assert.ok(/You must first use the "Select First Lane" command\./.test(errs[0].message), 'next lane before the first');
  errs = await t.runCommand('gelReplotLanes', undefined, { expectError: true });
  assert.ok(/The data needed to re-plot the lanes is not available/.test(errs[0].message), 're-plot before any plot');
  await t.runCommand('gelFirstLane');
  const s1 = fx.steps[1], s2 = fx.steps[2];
  api.setRoi({ type: 'rect', x: s1.x, y: s1.y, w: s1.w, h: s1.h });
  await t.runCommand('gelNextLane');
  // a rectangle of another size: refused, and "Plot Lanes" still plots with the lanes it has
  api.setRoi({ type: 'rect', x: s2.x, y: s2.y, w: s2.w - 2, h: s2.h });
  errs = await t.runCommand('gelNextLane', undefined, { expectError: true });
  assert.ok(/Selections must all be the same size\./.test(errs[0].message), 'a lane of another size');
  api.setRoi({ type: 'rect', x: s2.x, y: s2.y, w: s2.w, h: s2.h });
  await t.runCommand('gelPlotLanes');
  const plots = await docNamed(t, 'Plots of');
  assert.equal(plots.length, 1);
  const lanesAnn = api.annotations.get(gel);
  assert.ok(lanesAnn.items.some((i) => i.kind === 'roi'), 'the lanes are outlined on the gel');
  const want = decode(fx.plot.data, 8), W = fx.plot.width, H = fx.plot.height;
  const text = { x: 5, y: 0, w: javaWidth(12, fx.title + '; Uncalibrated'), h: 17 };
  const got1 = await t.pixels(plots[0].docId, 0);
  samePixels(got1, want, W, H, [text], 'Plot Lanes');
  assert.equal(plots[0].width, W); assert.equal(plots[0].height, H);
  // Re-plot Lanes: the same plot again
  await t.runCommand('gelReplotLanes');
  const again = await docNamed(t, 'Plots of');
  assert.equal(again.length, 2);
  samePixels(await t.pixels(again[1].docId, 0), want, W, H, [text], 'Re-plot Lanes');
  // Reset: the lanes are forgotten ("Select Next Lane" asks for the first one again), the replot data too
  api.setRoi({ type: 'rect', x: s2.x, y: s2.y, w: s2.w, h: s2.h });
  await t.runCommand('gelReset', undefined, undefined);
  await t.activate(gel);
  api.setRoi({ type: 'rect', x: s2.x, y: s2.y, w: s2.w, h: s2.h });
  errs = await t.runCommand('gelNextLane', undefined, { expectError: true });
  assert.ok(/You must first use/.test(errs[0].message), 'after Reset');
  errs = await t.runCommand('gelReplotLanes', undefined, { expectError: true });
  assert.ok(/re-plot/.test(errs[0].message), 'Reset forgets the replot data');
  t.close();
});

await test('the operator\'s part: lines are drawn into the plots, the wand measures the peaks, Label Peaks labels them (Results Area / Percent as the jar)', async () => {
  const fx = fixture('vertical_default');
  const t = await fresh();
  const api = t.api('ana');
  const gel = await api.addDoc(imageOfFx(fx.input, fx.title), { placement: 'tab' });
  for (const s of fx.steps) {
    api.setRoi({ type: 'rect', x: s.x, y: s.y, w: s.w, h: s.h });
    await t.runCommand(s.cmd === 'Select First Lane' ? 'gelFirstLane' : s.cmd === 'Plot Lanes' ? 'gelPlotLanes' : 'gelNextLane');
  }
  const plots = (await docNamed(t, 'Plots of'))[0].docId;
  const W = fx.plot.width, H = fx.plot.height;
  // the line tool: each straight line is burnt into the plot and the selection goes
  for (const [x1, y1, x2, y2] of fx.lines) {
    api.setRoi({ type: 'line', x1, y1, x2, y2, width: 1 }, { docId: plots });
    await new Promise((r) => setTimeout(r, 40));
  }
  // the burns are queued behind the gestures: wait for the last one, however slow the machine
  const linesWant = decode(fx.afterLines.data, 8), titleBox = { x: 5, y: 0, w: javaWidth(12, fx.title + '; Uncalibrated'), h: 17 };
  const burnt = (px) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (x >= titleBox.x && x < titleBox.x + titleBox.w && y < titleBox.h) continue; if (px[y * W + x] !== linesWant[y * W + x]) return false; } return true; };
  for (let k = 0; k < 200 && !burnt(await t.pixels(plots, 0)); k++) await new Promise((r) => setTimeout(r, 100));
  samePixels(await t.pixels(plots, 0), linesWant, W, H, [titleBox], 'after the lines');
  // the wand tool: a click inside each peak
  api.setTool('wand');
  const got = [];
  for (const [x, y] of fx.clicks) {
    let res = null;
    for (let k = 0; k < 40 && !res; k++) { res = await api.compute('wand', { x, y, tolerance: 0, connectivity: 8, lower: 0, upper: 0, legacy: true }, { docId: plots, channel: 0, roi: null }); if (!res) await new Promise((r) => setTimeout(r, 50)); }
    api.setRoi({ type: 'polygon', points: res.points, traced: true }, { docId: plots });
    await new Promise((r) => setTimeout(r, 80));
    got.push(res);
  }
  for (let k = 0; k < 200 && (api.results.get().columns.Area || []).length < fx.measured.length; k++) await new Promise((r) => setTimeout(r, 100));
  if (process.env.PF_VERBOSE) console.log('errors', JSON.stringify(t.errors), JSON.stringify(api.results.get()).slice(0, 300));
  const areas = api.results.get().columns.Area;
  assert.equal(areas.length, fx.measured.length, 'one row per click');
  fx.measured.forEach((m, i) => assert.ok(Math.abs(areas[i] - m.area) < 1e-9, `peak ${i}: ${areas[i]} != ${m.area}`));
  await t.runCommand('gelLabelPeaks');
  const labelled = await t.pixels(plots, 0);
  const entries = fx.measured.map((m) => ({ measured: m.area, rect: { x: m.bounds[0], y: m.bounds[1], w: m.bounds[2], h: m.bounds[3] } }));
  const lab = A.gelLabel(decode(fx.afterLines.data, 8), W, H, { entries, percent: true, plotHeight: fx.plot.plotHeight });
  samePixels(labelled, decode(fx.labelled.data, 8), W, H, lab.labels.map((l) => ({ x: l.x, y: l.y - l.h, w: l.w, h: l.h })).concat([{ x: 5, y: 0, w: javaWidth(12, fx.title + '; Uncalibrated'), h: 17 }]), 'Label Peaks');
  const after = api.results.get().columns;
  after.Area.forEach((a, i) => { assert.ok(Math.abs(a - fx.percentTable[i][0]) < 1e-9, 'area ' + i); assert.ok(Math.abs(after.Percent[i] - fx.percentTable[i][1]) < 1e-9, 'percent ' + i); });
  // "There are no peak area measurements." once the counter is back at 0
  const errs = await t.runCommand('gelLabelPeaks', undefined, { expectError: true });
  assert.ok(/There are no peak area measurements\./.test(errs[0].message));
  t.close();
});

await test('Gel Analyzer Options: the dialog, its keys, the recorded line', async () => {
  const t = await fresh();
  await t.runCommand('gelOptions', { vertical: 1.5, horizontal: 0.8, uncalibrated: true, label: false, invert: false });
  assert.deepEqual(JSON.parse(JSON.stringify(t.api('ana').settings.get('ana.gel'))), { vscale: 1.5, hscale: 0.8, od: true, percent: false, invert: false });
  await t.runMacro('run("Gel Analyzer Options...", "vertical=2 horizontal=1 label invert");');
  assert.deepEqual(JSON.parse(JSON.stringify(t.api('ana').settings.get('ana.gel'))), { vscale: 2, hscale: 1, od: false, percent: true, invert: true });
  t.close();
});

await test('Analyze Line Graph from the menu and from run(): the curves of the jar', async () => {
  for (const name of ['line_dark_on_white', 'line_threshold']) {
    const fx = fixture(name);
    const t = await fresh();
    const api = t.api('ana');
    const id = await api.addDoc(imageOfFx(fx.input, 'graph.tif'), { placement: 'tab' });
    if (fx.minThreshold !== null) await api.setThreshold(id, 0, { lower: fx.minThreshold, upper: fx.maxThreshold });
    await t.runCommand('anaLineGraph');
    const p1 = api.plots.list().filter((q) => q.title.startsWith('Line Graph'));
    assert.equal(p1.length, 1, name + ': one plot');
    assert.equal(p1[0].title, 'Line Graph-1');
    const spec = api.plots.get(p1[0].id).spec;
    assert.equal(spec.xLabel, 'X (pixels)'); assert.equal(spec.yLabel, 'Y (pixel)');
    const cols = fx.columns, curves = spec.series;
    assert.equal(curves.length, cols.length - 1, 'the number of curves');
    curves.forEach((s, k) => { const want = cols.find((c) => c.name === 'Y' + k).values; for (let i = 0; i < s.y.length; i++) assert.ok((Number.isNaN(s.y[i]) && want[i] === null) || Math.fround(want[i]) === s.y[i], `${name} curve ${k}[${i}]`); });
    await t.runMacro('run("Analyze Line Graph");');
    assert.equal(api.plots.list().filter((q) => q.title.startsWith('Line Graph')).length, 2);
    assert.ok(api.plots.list().some((q) => q.title === 'Line Graph-2'), 'WindowManager.getUniqueName');
    t.close();
  }
});

await test('Surface Plot from the menu, from run() and as a stack', async () => {
  const fx = fixture('surface_noaxis');
  const t = await fresh();
  const api = t.api('ana');
  const id = await api.addDoc(imageOfFx(fx.input, 'blobs.tif'), { placement: 'tab' });
  await t.runCommand('anaSurfacePlot', { polygon: 100, wireframe: false, shade: true, axis: false, source: false, fill: false, one: false, smooth: true });
  const plot = (await docNamed(t, 'Surface Plot'))[0];
  assert.equal(plot.width, fx.plot.width); assert.equal(plot.height, fx.plot.height);
  same(await t.pixels(plot.docId, 0), decode(fx.plot.data, 8), 'Surface Plot');
  await t.runMacro('run("Surface Plot...", "polygon=100 shade smooth");');
  assert.equal((await docNamed(t, 'Surface Plot')).length, 2);
  const stk = fixture('surface_stack');
  const planes = stk.inputs.map((p) => decode(p.data, 8));
  await api.addDoc({ name: 'stk', width: stk.inputs[0].width, height: stk.inputs[0].height, bitDepth: 8, nZ: 3, channels: [{ name: 'C', color: '#ffffff', planes }] }, { placement: 'tab' });
  await t.runMacro('run("Surface Plot...", "polygon=100 shade smooth stack");');
  const sp = (await docNamed(t, 'Surface Plot')).find((d) => d.nSlices === 3 || d.nZ === 3);
  assert.ok(sp, 'a stack of three plots');
  for (let z = 0; z < 3; z++) same((await t.engine('doc.tile', { docId: sp.docId, channel: 0, level: 0, tx: 0, ty: 0, pos: { z, t: 0 } })).data.slice(), decode(stk.plot.planes[z].data, 8), 'plane ' + z);
  // RGB: "Grayscale or pseudo-color image required"
  t.close();
});

await test('Plot XY Profile: the stack of plots, the shared scale, the messages of StackPlotter', async () => {
  for (const name of fs.readdirSync(FIX).filter((f) => /^xy_.*\.json\.gz$/.test(f)).map((f) => f.replace(/\.json\.gz$/, ''))) {
    const fx = fixture(name);
    const t = await fresh();
    const api = t.api('ana');
    const d = fx.dims;
    const bd = fx.inputs[0].bitDepth, planes = fx.inputs.map((p) => decode(p.data, bd));
    const spec = { name: 'stack.tif', width: fx.inputs[0].width, height: fx.inputs[0].height, bitDepth: bd, nZ: d[1], nT: d[2], hyperstack: d[1] > 1 && d[2] > 1 || d[2] > 1 && d[1] === 1 && false, channels: [{ name: 'C', color: '#ffffff', planes }] };
    const id = await api.addDoc(spec, { placement: 'tab' });
    const r = fx.roi;
    api.setRoi(r.type === 'rect' ? { type: 'rect', x: r.x, y: r.y, w: r.w, h: r.h } : r.type === 'polygon' && fx.roiType === 6 ? { type: 'polyline', points: r.pts.reduce((a, v, i) => (i % 2 ? (a[a.length - 1].push(v), a) : (a.push([v]), a)), []) } : { type: 'line', x1: 4, y1: 6, x2: 58, y2: 30, width: 1 });
    if (fx.position[1] > 1 && d[1] > 1) await api.setPosition({ z: fx.position[1] - 1 }, { docId: id });
    await t.runCommand('anaPlotXY');
    const out = (await docNamed(t, 'Profile Plots'))[0];
    assert.ok(out, name + ': Profile Plots opened');
    assert.equal(out.nSlices || out.nZ * out.nT, fx.out.nSlices, name + ': one plot per plane');
    assert.equal(out.width, fx.out.width); assert.equal(out.height, fx.out.height);
    // the profiles of every plane and the shared scale, as ProfilePlot computes them (the plot is drawn from them)
    const along = d[1] > 1 && d[2] > 1 ? 't' : d[1] > 1 ? 'z' : 't';
    const length = along === 'z' ? d[1] : d[2] > 1 ? d[2] : d[1];
    const roiNow = fx.roiType === 6 ? { type: 'polyline', points: fx.roi.pts.reduce((a2, v, i) => (i % 2 ? (a2[a2.length - 1].push(v), a2) : (a2.push([v]), a2)), []), width: 0 } : r.type === 'rect' ? { type: 'rect', x: r.x, y: r.y, w: r.w, h: r.h } : { type: 'line', x1: 4, y1: 6, x2: 58, y2: 30, width: 1 };
    const prof = await api.compute('plotXYProfiles', { roi: roiNow, along, length, c: 0, z: fx.position[1] - 1, t: 0, calibration: { pixelWidth: 1, pixelHeight: 1 }, interpolate: true }, { docId: id, roi: null });
    assert.ok(prof, 'the profiles op answers');
    assert.equal(prof.profiles.length, fx.profiles.length, name + ': one profile per plane');
    prof.profiles.forEach((p, k) => { assert.equal(p.length, fx.profiles[k].length, name + ' profile length'); p.forEach((v, i) => assert.ok(Math.abs(v - fx.profiles[k][i]) < 1e-9, `${name} profile ${k}[${i}]: ${v} != ${fx.profiles[k][i]}`)); });
    assert.ok(Math.abs(prof.ymin - fx.yMin) < 1e-9 && Math.abs(prof.ymax - fx.yMax) < 1e-9, name + ': the shared vertical range');
    t.close();
  }
  const t = await fresh();
  const api = t.api('ana');
  await api.addDoc({ name: 'one', width: 20, height: 20, bitDepth: 8, channels: [{ name: 'C', color: '#ffffff', data: new Uint8Array(400) }] }, { placement: 'tab' });
  let errs = await t.runCommand('anaPlotXY', undefined, { expectError: true });
  assert.ok(/Line or rectangular selection required/.test(errs[0].message), 'no selection');
  api.setRoi({ type: 'rect', x: 1, y: 1, w: 5, h: 5 });
  errs = await t.runCommand('anaPlotXY', undefined, { expectError: true });
  assert.ok(/This plugin requires a stack/.test(errs[0].message), 'one plane');
  t.close();
});

await test('Magic Montage Tools installs the toolset of the jar as the installed macro set', async () => {
  const t = await fresh();
  const api = t.api('macro');
  await t.runCommand('magicMontage');
  const ex = t.page.IJMacroPage && t.page.IJMacroPage._internals && t.page.IJMacroPage._internals.extras;
  const rows = ex.installed();
  const labels = rows.map((r) => r.label);
  for (const n of ['Extract Selected Panels', 'Montage to Stack', 'Crop Montage [F3]', 'Set Montage Layout', 'Change Montage Layout']) assert.ok(labels.includes(n), 'installed: ' + n);
  t.close();
});

await test('run() by ImageJ name: every command resolves (Reset, the lane commands, Plot XY Profile, Magic Montage Tools) and the macro answers the dialogs from its options', async () => {
  const t = await fresh();
  const api = t.api('ana');
  await api.addDoc({ name: 'stk.tif', width: 40, height: 30, bitDepth: 8, nZ: 3, channels: [{ name: 'C', color: '#ffffff', planes: [0, 1, 2].map((k) => Uint8Array.from({ length: 1200 }, (_, i) => (i * 7 + k * 40) & 255)) }] }, { placement: 'tab' });
  await t.runMacro('run("Reset");');
  api.setRoi({ type: 'line', x1: 2, y1: 3, x2: 30, y2: 20, width: 1 });
  await t.runMacro('run("Plot XY Profile");');
  assert.equal((await docNamed(t, 'Profile Plots')).length, 1);
  api.setRoi({ type: 'rect', x: 4, y: 2, w: 6, h: 20 });
  await t.runMacro('run("Select First Lane");');
  api.setRoi({ type: 'rect', x: 14, y: 2, w: 6, h: 20 });
  await t.runMacro('run("Select Next Lane");');
  api.setRoi({ type: 'rect', x: 24, y: 2, w: 6, h: 20 });
  await t.runMacro('run("Plot Lanes");');
  assert.equal((await docNamed(t, 'Plots of')).length, 1);
  await t.runMacro('run("Re-plot Lanes");');
  assert.equal((await docNamed(t, 'Plots of')).length, 2);
  await t.runMacro('run("Magic Montage Tools");');
  assert.ok(t.page.IJMacroPage._internals.extras.installed().length > 5, 'the toolset is installed');
  t.close();
});

await test('browser findings: default Surface Plot options on a plain Grays image, a quiet threshold on the gel plots, the Line Graph is the current image of a macro', async () => {
  const fx = fixture('surface_axis');
  const t = await fresh();
  const api = t.api('ana');
  await api.addDoc(imageOfFx(fx.input, 'blobs.tif'), { placement: 'tab' });
  await t.runMacro('run("Surface Plot...", "polygon=100 shade draw_axis smooth");');
  const sp = (await docNamed(t, 'Surface Plot'))[0];
  assert.ok(sp, 'the default options of ImageJ run (no layout error)');
  assert.equal(sp.width, fx.plot.width); assert.equal(sp.height, fx.plot.height);
  // the lane commands leave the threshold quiet: the Wand sees 0-0, no Threshold window is open, no overlay is painted
  const g = fixture('vertical_default');
  const gel = await api.addDoc(imageOfFx(g.input, g.title), { placement: 'tab' });
  for (const st of g.steps) { api.setRoi({ type: 'rect', x: st.x, y: st.y, w: st.w, h: st.h }); await t.runCommand(st.cmd === 'Select First Lane' ? 'gelFirstLane' : st.cmd === 'Plot Lanes' ? 'gelPlotLanes' : 'gelNextLane'); }
  const plotsDoc = (await docNamed(t, 'Plots of'))[0].docId;
  await t.activate?.(plotsDoc);
  const thr = api.state().threshold;
  assert.ok(!thr || (thr.lower === 0 && thr.upper === 0), 'the plots keep 0-0');
  assert.ok(!t.page.document.body.children.some?.((c) => /threshold/i.test(String(c.className || ''))), 'no Threshold window');
  const plots = (await docNamed(t, 'Plots of'))[0].docId;
  // Line graph: getTitle() answers the plot
  const lg = fixture('line_dark_on_white');
  await api.addDoc(imageOfFx(lg.input, 'graph.tif'), { placement: 'tab' });
  await t.runMacro('run("Analyze Line Graph"); print(getTitle());');
  assert.equal(t.macroLog().slice(-1)[0], 'Line Graph-1');
  t.close();
});

console.log(`\n${passed} passed`);
