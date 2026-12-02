// PF lane fft — FD Math, Custom Filter, Make Circular Selection, Redisplay Power Spectrum, Show Circular Masks and the complex output / "Do forward
// transform" of FFT Options…, against the goldens of the real ImageJ 1.54p jar (tests/fixtures/ij-pf/fft, tools/ij_fixtures/pf/run_fft.sh):
// the menu command, run() from a macro with its options, and the Recorder's line.
//
// Run: node tests/js/test_ij_pf_fft.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { boot, until, EN } from './ij_harness.mjs';
import { ROOT } from './harness.mjs';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'ij-pf', 'fft');
if (!fs.existsSync(path.join(FIX, 'fdmath.json'))) { console.log('SKIP test_ij_pf_fft: the fixtures are absent (tools/ij_fixtures/pf/run_fft.sh)'); process.exit(0); }
const load = (f) => JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
function decode(d, bitDepth) {
  if (Array.isArray(d)) {
    const a = Float64Array.from(d, (v) => (v === null ? NaN : v));
    return bitDepth === 8 ? Uint8Array.from(a) : bitDepth === 16 ? Uint16Array.from(a) : Float32Array.from(a);
  }
  const b = Buffer.from(d.b64, 'base64');
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  return d.dtype === 'u8' ? new Uint8Array(ab) : d.dtype === 'u16' ? new Uint16Array(ab) : new Float32Array(ab);
}
const imageOf = (o, name, extra) => Object.assign({ name, width: o.width, height: o.height, bitDepth: o.bitDepth, channels: [{ data: decode(o.data, o.bitDepth), name: 'C', color: '#ffffff' }] }, extra || {});
const same = (got, want, what) => {
  assert.equal(got.length, want.length, what + ': length');
  for (let i = 0; i < got.length; i++) if (!Object.is(got[i], want[i]) && !(got[i] === 0 && want[i] === 0)) assert.fail(`${what}: value ${i}: ${got[i]} != ${want[i]}`);
};
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL ' + name); throw e; }
}
async function fresh() { const t = await boot({ channels: 1, immediateMessages: true }); await t.open(); return t; }
const byName = (docs, name) => docs.find((d) => d.name === name);
const infoOf = (t, docId) => t.engine('doc.info', { docId });
const planeOf = async (t, docId, z) => (await t.engine('doc.tile', { docId, channel: 0, level: 0, tx: 0, ty: 0, pos: { z: z || 0, t: 0 } })).data.slice();

// ═════════════ menu ═════════════
await test('menu: ids, paths, orders and ImageJ labels; the refusal table no longer holds the five commands', async () => {
  const t = await fresh();
  const rows = [['fftRedisplay', 'Process', 'FFT', 30, 'Redisplay Power Spectrum'], ['fftCustom', 'Process', 'FFT', 60, 'Custom Filter…'], ['fftMath', 'Process', 'FFT', 70, 'FD Math…'],
    ['fftCircle', 'Process', 'FFT', 90, 'Make Circular Selection…'], ['fftCircMasks', 'Process', 'Filters', 180, 'Show Circular Masks…']];
  for (const [id, a, b, order, label] of rows) {
    const c = t.cmd(id);
    assert.ok(c, id);
    assert.deepEqual(JSON.parse(JSON.stringify(c.menu)), [a, b], id + ' menu');
    assert.equal(c.order, order, id + ' order');
    assert.equal(EN.cmd[id], label, id + ' label');
  }
  const C = vm.runInContext('IJMacroCmds', t.page);
  for (const [id, name] of [['fftMath', 'FD Math...'], ['fftCustom', 'Custom Filter...'], ['fftCircle', 'Make Circular Selection...'], ['fftRedisplay', 'Redisplay Power Spectrum'], ['fftCircMasks', 'Show Circular Masks...']]) {
    const r = C.resolve(name);
    assert.equal(r.id, id, name);
    assert.ok(!r.refuse, name + ' is not refused');
  }
  t.close();
});

// ═════════════ FD Math ═════════════
const MATH = load('fdmath.json');
await test('FD Math: every operation, with and without the inverse, on plain images, FFT windows and one image twice = the jar (bit exact); the spectrum result inverts like the jar', async () => {
  const t = await fresh();
  const api = t.api('fft');
  let k = 0;
  for (const c of MATH.cases) {
    const mk = async (d, tag) => {
      const id = await api.addDoc(imageOf(d.source, tag), { placement: 'tab' });
      if (d.kind === 'fft') {
        await t.runCommand('fftForward');
        return byName(await t.docs(), 'FFT of ' + tag).docId;
      }
      return id;
    };
    const id1 = await mk(c.operand1, 'a' + k);
    const id2 = c.operand2.kind === 'same' ? id1 : await mk(c.operand2, 'b' + k);
    const title = 'R' + k++;
    await t.runCommand('fftMath', { image1: id1, operation: c.operation.toLowerCase(), image2: id2, title, inverse: c.inverse });
    const out = byName(await t.docs(), title);
    const what = `${c.name} ${c.operation} inverse=${c.inverse}`;
    assert.ok(out, what + ': the result image');
    assert.equal(out.bitDepth, 32, what);
    same(await planeOf(t, out.docId), decode(c.output.data, 32), what);
    const ch = (await infoOf(t, out.docId)).channels[0].display;
    assert.equal(ch.min, Math.fround(c.displayMin), what + ' display min');
    assert.equal(ch.max, Math.fround(c.displayMax), what + ' display max');
    if (!c.inverse) {
      // FFT.inverse of the spectrum: the FHT of the result, no mask (32-bit image: no notice), quadrant swap
      await t.runCommand('fftInverse');
      const inv = byName(await t.docs(), 'Inverse FFT of ' + title);
      assert.ok(inv, what + ': inverse image');
      same(await planeOf(t, inv.docId), decode(c.inverseOfResult.data, 32), what + ' inverse of the spectrum');
    }
  }
  t.close();
});

await test('FD Math: the result takes the calibration of image 1 when scaled, else image 2, none when both are scaled and differ', async () => {
  const t = await fresh();
  const api = t.api('fft');
  const img = (n) => ({ width: 16, height: 16, bitDepth: 8, data: Array.from({ length: 256 }, (_, i) => (i * 7 + n) & 255) });
  let k = 0;
  for (const c of MATH.calibration) {
    const cal = (x) => ({ pixelWidth: x.pixelWidth, pixelHeight: x.pixelHeight, pixelDepth: x.pixelDepth, unit: x.unit });
    const a = await api.addDoc(imageOf(img(1), 'ca' + k, { calibration: cal(c.cal1) }), { placement: 'tab' });
    const b = await api.addDoc(imageOf(img(2), 'cb' + k, { calibration: cal(c.cal2) }), { placement: 'tab' });
    const title = 'C' + k++;
    await t.runCommand('fftMath', { image1: a, operation: 'correlate', image2: b, title, inverse: true });
    const out = byName(await t.docs(), title);
    assert.equal(out.calibration.pixelWidth, c.result.pixelWidth, 'pixelWidth ' + k);
    assert.equal(out.calibration.pixelHeight, c.result.pixelHeight);
    assert.equal(out.calibration.unit === 'um' ? 'µm' : out.calibration.unit, c.result.unit);
  }
  t.close();
});

await test('FD Math: only square power-of-2 images are offered; none = ImageJ\'s message; different sizes refused', async () => {
  const t = await fresh();
  const api = t.api('fft');
  const gen = (w, h) => ({ width: w, height: h, bitDepth: 8, data: Array.from({ length: w * h }, (_, i) => i & 255) });
  await api.addDoc(imageOf(gen(20, 12), 'odd'), { placement: 'tab' });
  const errs = await t.runCommand('fftMath', {}, { expectError: true }).catch((e) => [e]);
  assert.ok(errs.length >= 1, 'an error is reported with no eligible image');
  const a = await api.addDoc(imageOf(gen(16, 16), 's16'), { placement: 'tab' });
  const b = await api.addDoc(imageOf(gen(32, 32), 's32'), { placement: 'tab' });
  await t.runCommand('fftMath', { image1: a, operation: 'convolve', image2: b, title: 'bad', inverse: true }, { expectError: true });
  assert.ok(!byName(await t.docs(), 'bad'), 'no result for two sizes');
  const spec = t.log.dialogSpecs[t.log.dialogSpecs.length - 1];
  const ids = spec.fields.map((f) => f.id);
  assert.equal(JSON.stringify(ids), JSON.stringify(['image1', 'operation', 'image2', 'title', 'inverse']));
  assert.equal(spec.title, 'FFT Math');
  assert.equal(spec.fields.find((f) => f.id === 'title').value, 'Result');
  assert.equal(spec.fields.find((f) => f.id === 'inverse').value, true);
  t.close();
});

// ═════════════ Custom Filter ═════════════
const CUSTOM = load('custom.json');
await test('Custom Filter: 8 / 16 / 32-bit images, 8 / 16 / 32-bit filters (scaled, resized), stacks, selections = the jar (pixels and display range)', async () => {
  for (const c of CUSTOM.cases) {
    const t = await fresh();
    const api = t.api('fft');
    const f = await api.addDoc(imageOf(c.filter.image, 'flt'), { placement: 'tab' });
    let id;
    if (c.stack > 1) {
      id = await api.addDoc({ name: 'src', width: c.width, height: c.height, bitDepth: c.bitDepth, nZ: c.stack, nT: 1,
        channels: [{ name: 'C', color: '#ffffff', planes: c.inputs.map((i) => decode(i.data, c.bitDepth)) }] }, { placement: 'tab' });
    } else id = await api.addDoc(imageOf(c.inputs[0], 'src'), { placement: 'tab' });
    if (c.roi) api.setRoi({ type: c.roi.type, x: c.roi.x, y: c.roi.y, w: c.roi.w, h: c.roi.h }, { docId: id });
    const values = { filter: f };
    if (c.stack > 1) values.processStack = c.processStack;
    await t.runCommand('fftCustom', values);
    for (let z = 0; z < c.stack; z++) {
      const got = await planeOf(t, id, z);
      const want = decode(c.outputs[z].data, c.bitDepth);
      if (c.bitDepth === 32) same(got, want, `${c.name} slice ${z}`); else assert.deepEqual(Array.from(got), Array.from(want), `${c.name} slice ${z}`);
    }
    const d = (await infoOf(t, id)).channels[0].display;
    assert.ok(Math.abs(d.min - c.displayMin) <= 1e-3 * Math.max(1, Math.abs(c.displayMin)) && Math.abs(d.max - c.displayMax) <= 1e-3 * Math.max(1, Math.abs(c.displayMax)),
      `${c.name} display ${d.min}..${d.max} vs ${c.displayMin}..${c.displayMax}`);
    t.close();
  }
});

await test('Custom Filter: the refusals of FFTCustomFilter (no filter image, the image itself, a stack)', async () => {
  const t = await fresh();
  const api = t.api('fft');
  const gen = (w, h) => ({ width: w, height: h, bitDepth: 8, data: Array.from({ length: w * h }, (_, i) => (i * 3) & 255) });
  const on = async (id) => {
    const c = t.shell.opts.commands.find((x) => x.id === 'winImg' + id);
    assert.ok(c, 'window menu entry');
    await c.run();
    await until(() => t.activeId() === id, 'image on screen');
  };
  const a = await api.addDoc(imageOf(gen(16, 16), 'only'), { placement: 'tab' });
  await on(a);
  const e1 = await t.runCommand('fftCustom', {}, { expectError: true }).catch((e) => [e]);
  assert.ok(e1.length >= 1, 'no filter image open');
  const b = await api.addDoc(imageOf(gen(16, 16), 'other'), { placement: 'tab' });
  const st = await api.addDoc({ name: 'stk', width: 16, height: 16, bitDepth: 8, nZ: 2, nT: 1, channels: [{ name: 'C', color: '#ffffff', planes: [new Uint8Array(256), new Uint8Array(256)] }] }, { placement: 'tab' });
  await on(b);
  const e2 = await t.runCommand('fftCustom', { filter: b }, { expectError: true }).catch((e) => [e]);
  assert.ok(e2.length >= 1, 'the filter is the image itself');
  const e3 = await t.runCommand('fftCustom', { filter: st }, { expectError: true }).catch((e) => [e]);
  assert.ok(e3.length >= 1, 'the filter is a stack');
  t.close();
});

// ═════════════ Redisplay Power Spectrum ═════════════
const RED = load('redisplay.json');
await test('Redisplay Power Spectrum: the edited spectrum is replaced by the spectrum of the transform (8 bits, undoable); an FD Math spectrum becomes 8-bit; a plain image is refused', async () => {
  const t = await fresh();
  const api = t.api('fft');
  let k = 0;
  for (const c of RED.cases) {
    let psId;
    if (c.source) {
      const src = await api.addDoc(imageOf(c.source, 'rs' + k), { placement: 'tab' });
      await t.runCommand('fftForward');
      const fft = byName(await t.docs(), 'FFT of rs' + k);
      assert.deepEqual(Array.from(await planeOf(t, fft.docId)), Array.from(decode(c.powerSpectrum.data, 8)), 'the spectrum itself');
      // the operator edits the spectrum: a copy of the spectrum document with the fixture's edited pixels, same provenance
      psId = await api.addDoc(imageOf(c.edited, 'FFT of rs' + k), { placement: 'tab', provenance: Object.assign({}, fft.provenance) });
    } else {
      const a = await api.addDoc(imageOf(c.fdmath.image1, 'ma' + k), { placement: 'tab' });
      const b = await api.addDoc(imageOf(c.fdmath.image2, 'mb' + k), { placement: 'tab' });
      await t.runCommand('fftMath', { image1: a, operation: 'convolve', image2: b, title: 'M' + k, inverse: false });
      psId = byName(await t.docs(), 'M' + k).docId;
    }
    await t.runCommand('fftRedisplay');
    const out = await infoOf(t, psId);
    assert.equal(out.bitDepth, c.outBitDepth, 'bit depth');
    assert.deepEqual(Array.from(await planeOf(t, psId)), Array.from(decode(c.output.data, 8)), 'case ' + k);
    k++;
  }
  const plain = await api.addDoc(imageOf({ width: 16, height: 16, bitDepth: 8, data: Array.from({ length: 256 }, (_, i) => i) }, 'plain'), { placement: 'tab' });
  await t.runCommand('fftRedisplay', undefined, { expectError: true });
  assert.ok(plain !== undefined);
  t.close();
});

// ═════════════ FFT Options: complex output, Do forward transform ═════════════
const CPX = load('complex.json');
await test('FFT Options…: "Complex Fourier Transform" gives the Real / Imaginary stack of the jar; "Do forward transform" runs the FFT with the boxes ticked', async () => {
  const t = await fresh();
  const api = t.api('fft');
  let k = 0;
  for (const c of CPX.cases) {
    await api.addDoc(imageOf(c.source, 'cx' + k), { placement: 'tab' });
    await t.runCommand('fftOptions', { fftWindow: false, rawPs: false, complex: true, doTransform: true });
    const docs = await t.docs();
    const cx = byName(docs, 'Complex of cx' + k);
    assert.ok(cx, 'Complex of …');
    assert.equal(cx.bitDepth, 32);
    assert.equal(cx.nZ, 2);
    assert.equal(byName(docs, 'FFT of cx' + k), undefined, 'no FFT window when only the complex box is ticked');
    same(await planeOf(t, cx.docId, 0), decode(c.real.data, 32), 'real ' + k);
    same(await planeOf(t, cx.docId, 1), decode(c.imaginary.data, 32), 'imaginary ' + k);
    const labels = await t.engine('doc.labels', { docId: cx.docId });
    assert.deepEqual(Array.from(labels.labels || labels), c.labels);
    const d = (await infoOf(t, cx.docId)).channels[0].display;
    assert.ok(Math.abs(d.min - c.displayMin) <= 1e-4 * Math.abs(c.displayMin) + 1e-6 && Math.abs(d.max - c.displayMax) <= 1e-4 * Math.abs(c.displayMax) + 1e-6, `display ${d.min}..${d.max} vs ${c.displayMin}..${c.displayMax}`);
    k++;
  }
  assert.equal(t.settings.get('fft.complex'), true);
  // the box without "Do forward transform" only stores the setting; the plain FFT then honours it
  await t.runCommand('fftOptions', { fftWindow: true, rawPs: false, complex: true, doTransform: false });
  assert.equal(t.settings.get('fft.doTransform'), false);
  const before = (await t.docs()).length;
  await t.runCommand('fftForward');
  const docs = await t.docs();
  assert.equal(docs.length, before + 2, 'the complex stack and the FFT window');
  t.close();
});

// ═════════════ Make Circular Selection ═════════════
const CIRC = load('circle.json');
await test('Make Circular Selection: the oval of CircularRoiMaker (bounds and mask of the jar), the default radius, the macro key', async () => {
  const t = await fresh();
  const api = t.api('fft');
  const IJRoi = vm.runInContext('IJRoi', t.page);
  let lastR = 0;
  for (const c of CIRC.cases) {
    const [w, h] = c.size;
    const id = await api.addDoc({ name: 'c', width: w, height: h, bitDepth: 8, channels: [{ name: 'C', color: '#ffffff', data: new Uint8Array(w * h) }] }, { placement: 'tab' });
    await t.runCommand('fftCircle', { radius: c.clamped });
    const roi = t.api('fft').state().roi;
    assert.ok(roi, 'a selection');
    assert.equal(roi.type, 'oval');
    assert.deepEqual([roi.x, roi.y, roi.w, roi.h], [c.roi.x, c.roi.y, c.roi.w, c.roi.h], `bounds r=${c.radius} ${w}x${h}`);
    const m = IJRoi.mask(roi, w, h);
    if (c.roi.mask) {
      const want = decode(c.roi.mask.data, 8);
      assert.deepEqual([m.x, m.y, m.w, m.h], [c.roi.mask.x, c.roi.mask.y, c.roi.mask.w, c.roi.mask.h]);
      assert.deepEqual(Array.from(m.data), Array.from(want), `mask r=${c.radius} ${w}x${h}`);
    }
    const spec = t.log.dialogSpecs[t.log.dialogSpecs.length - 1];
    assert.equal(spec.title, 'Circular ROI');
    assert.equal(spec.fields[0].id, 'radius');
    // saveRadius: the first run offers width/4 (limited to half a side), the next ones the radius of the last run
    assert.equal(spec.fields[0].value, lastR === 0 ? Math.min(c.defaultRadius, Math.trunc(w / 2), Math.trunc(h / 2)) : Math.min(lastR, Math.trunc(w / 2), Math.trunc(h / 2)));
    lastR = c.clamped;
    assert.equal(spec.fields[0].max, Math.trunc(w / 2));
    await t.engine('doc.close', { docId: id });
  }
  t.close();
});

// ═════════════ Show Circular Masks ═════════════
const MASKS = load('masks.json');
await test('Show Circular Masks: the 99 slices (labels, kernel pixel counts, bits) of RankFilters.showMasks', async () => {
  const t = await fresh();
  await t.runCommand('fftCircMasks');
  const d = byName(await t.docs(), 'Masks');
  assert.ok(d, 'the Masks image');
  assert.equal(d.width, MASKS.width); assert.equal(d.height, MASKS.height); assert.equal(d.bitDepth, 32); assert.equal(d.nZ, MASKS.nSlices);
  const labels = await t.engine('doc.labels', { docId: d.docId });
  assert.deepEqual(Array.from(labels.labels || labels), MASKS.slices.map((s) => s.label));
  for (let z = 0; z < MASKS.nSlices; z++) {
    const px = await planeOf(t, d.docId, z);
    let ones = 0, h = 0xcbf29ce484222325n;
    for (const v of px) { if (v !== 0) ones++; h ^= v !== 0 ? 1n : 0n; h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
    assert.equal(ones, MASKS.slices[z].ones, 'ones of slice ' + z);
    assert.equal(h.toString(16), MASKS.slices[z].fnv, 'bits of slice ' + z);
  }
  const dd = (await infoOf(t, d.docId)).channels[0].display;
  assert.equal(dd.min, MASKS.displayMin); assert.equal(dd.max, MASKS.displayMax);
  t.close();
});

// ═════════════ run() from a macro, and the Recorder ═════════════
await test('macros: run("FD Math...", …), run("Custom Filter...", …), run("Make Circular Selection...", "radius=…"), run("Redisplay Power Spectrum"), run("Show Circular Masks..."), run("FFT Options...", "complex do")', async () => {
  const t = await fresh();
  const api = t.api('fft');
  const gen = (n, s) => ({ width: n, height: n, bitDepth: 8, data: Array.from({ length: n * n }, (_, i) => (i * s + (i >> 3)) & 255) });
  await api.addDoc(imageOf(gen(16, 5), 'ma'), { placement: 'tab' });
  await api.addDoc(imageOf(gen(16, 9), 'mb'), { placement: 'tab' });
  const r = await t.runMacro('run("FD Math...", "image1=ma operation=Convolve image2=mb result=Out do");\nrun("Make Circular Selection...", "radius=5");\nrun("Show Circular Masks...");');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const docs = await t.docs();
  assert.ok(byName(docs, 'Out'), 'FD Math result');
  assert.ok(byName(docs, 'Masks'), 'masks');
  const a = byName(docs, 'ma');
  const r2 = await t.runMacro('selectImage("ma");\nrun("Custom Filter...", "filter=mb");\nrun("FFT Options...", "fft complex do");');
  assert.equal(r2.ok, true, JSON.stringify(r2.error));
  assert.ok(byName(await t.docs(), 'Complex of ma'), 'FFT Options do=…');
  assert.ok(byName(await t.docs(), 'FFT of ma'));
  const r3 = await t.runMacro('selectImage("FFT of ma");\nrun("Redisplay Power Spectrum");');
  assert.equal(r3.ok, true, JSON.stringify(r3.error));
  assert.ok(a);
  t.close();
});


// ═════════════ RGB images ═════════════
const rgbDoc = (o, name, extra) => Object.assign({ name, width: o.width, height: o.height, bitDepth: 8, rgb: true,
  channels: [['Red', '#ff0000'], ['Green', '#00ff00'], ['Blue', '#0000ff']].map(([n, color], k) => ({ name: n, color, data: decode(o.planes[k].data, 8) })) }, extra || {});
const rgbStackDoc = (inputs, name) => ({ name, width: inputs[0].width, height: inputs[0].height, bitDepth: 8, rgb: true, nZ: inputs.length, nT: 1,
  channels: [['Red', '#ff0000'], ['Green', '#00ff00'], ['Blue', '#0000ff']].map(([n, color], k) => ({ name: n, color, planes: inputs.map((i) => decode(i.planes[k].data, 8)) })) });

const MATH_RGB = load('fdmath_rgb.json');
await test('FD Math on RGB images: the grey value is transformed (bit exact against the jar)', async () => {
  const t = await fresh();
  const api = t.api('fft');
  let k = 0;
  for (const c of MATH_RGB.cases) {
    const id1 = await api.addDoc(rgbDoc(c.operand1.rgb, 'ra' + k), { placement: 'tab' });
    const id2 = c.operand2.rgb ? await api.addDoc(rgbDoc(c.operand2.rgb, 'rb' + k), { placement: 'tab' }) : await api.addDoc(imageOf(c.operand2.source, 'rb' + k), { placement: 'tab' });
    const title = 'RR' + k++;
    await t.runCommand('fftMath', { image1: id1, operation: c.operation.toLowerCase(), image2: id2, title, inverse: c.inverse });
    const out = byName(await t.docs(), title);
    assert.ok(out, c.name + ' ' + c.operation);
    same(await planeOf(t, out.docId), decode(c.output.data, 32), `${c.name} ${c.operation} inverse=${c.inverse}`);
  }
  t.close();
});

const CUSTOM_RGB = load('custom_rgb.json');
await test('Custom Filter on RGB images: the HSB brightness is filtered, then the plane on screen is contrast stretched (jar pixels)', async () => {
  for (const c of CUSTOM_RGB.cases) {
    const t = await fresh();
    const api = t.api('fft');
    const f = await api.addDoc(imageOf(c.filter, 'flt'), { placement: 'tab' });
    const id = c.stack > 1 ? await api.addDoc(rgbStackDoc(c.inputs, 'src'), { placement: 'tab' }) : await api.addDoc(rgbDoc(c.inputs[0], 'src'), { placement: 'tab' });
    const on = t.shell.opts.commands.find((x) => x.id === 'winImg' + id);
    await on.run();
    await until(() => t.activeId() === id, 'image on screen');
    const values = { filter: f };
    if (c.stack > 1) values.processStack = c.processStack;
    await t.runCommand('fftCustom', values);
    for (let z = 0; z < c.stack; z++) {
      for (let k = 0; k < 3; k++) {
        const got = (await t.engine('doc.tile', { docId: id, channel: k, level: 0, tx: 0, ty: 0, pos: { z, t: 0 } })).data;
        const want = decode(c.outputs[z].planes[k].data, 8);
        let bad = 0, first = '';
        for (let i = 0; i < want.length; i++) if (got[i] !== want[i]) { if (!bad++) first = `pixel ${i}: ${got[i]} != ${want[i]}`; }
        assert.equal(bad, 0, `${c.name} slice ${z} plane ${k}: ${bad} of ${want.length} pixels differ, first ${first}`);
      }
    }
    t.close();
  }
});

await test('Inverse FFT of a "Complex of …" stack: the Real / Imaginary stack of the jar, its name (leading space, -1, DUP_ when padded) and display range', async () => {
  const t = await fresh();
  const api = t.api('fft');
  let k = 0;
  for (const c of CPX.cases) {
    const src = 'ci' + k++;
    await api.addDoc(imageOf(c.source, src), { placement: 'tab' });
    await t.runCommand('fftOptions', { fftWindow: false, rawPs: false, complex: true, doTransform: true });
    const cx = byName(await t.docs(), 'Complex of ' + src);
    await t.runCommand('fftInverse');
    const want = c.inverse;
    const name = (want.name.startsWith('DUP_') ? 'DUP_' : '') + ' ' + src + '-1';
    const out = byName(await t.docs(), name);
    assert.ok(out, 'result image ' + JSON.stringify(name) + ' (jar: ' + JSON.stringify(want.name) + ')');
    assert.equal(out.width, want.width); assert.equal(out.height, want.height); assert.equal(out.nZ, 2);
    same(await planeOf(t, out.docId, 0), decode(want.real.data, 32), 'real ' + name);
    same(await planeOf(t, out.docId, 1), decode(want.imaginary.data, 32), 'imaginary ' + name);
    const d = (await infoOf(t, out.docId)).channels[0].display;
    assert.equal(d.min, Math.fround(want.displayMin)); assert.equal(d.max, Math.fround(want.displayMax));
    assert.ok(cx);
  }
  t.close();
});


const FFT_RGB = load('fft_rgb.json');
await test('FFT / Inverse FFT of an RGB image: the HSB brightness is transformed and the inverse puts it back into the colours (jar pixels; pass / filter masks; a selection)', async () => {
  const t = await fresh();
  const api = t.api('fft');
  let k = 0;
  for (const c of FFT_RGB.cases) {
    const name = 'rf' + k++;
    const id = await api.addDoc(rgbDoc(c.input, name), { placement: 'tab' });
    if (c.roi) api.setRoi({ type: 'rect', x: c.roi.x, y: c.roi.y, w: c.roi.w, h: c.roi.h }, { docId: id });
    await t.runCommand('fftForward');
    const fft = byName(await t.docs(), 'FFT of ' + name);
    assert.ok(fft, 'FFT window');
    assert.equal(fft.width, c.padded);
    assert.deepEqual(Array.from(await planeOf(t, fft.docId)), Array.from(decode(c.ps8.data, 8)), `${name} power spectrum`);
    const edited = await api.addDoc(imageOf(c.psEdited, 'FFT of ' + name, { }), { placement: 'tab', provenance: Object.assign({}, fft.provenance) });
    const on = t.shell.opts.commands.find((x) => x.id === 'winImg' + edited);
    await on.run();
    await until(() => t.activeId() === edited, 'edited spectrum on screen');
    await t.runCommand('fftInverse');
    const docs = (await t.docs()).filter((d) => d.name === 'Inverse FFT of ' + name);
    const out = docs[docs.length - 1];
    assert.ok(out, 'inverse image');
    assert.equal(out.rgb, true, 'an RGB image');
    for (let ch = 0; ch < 3; ch++) {
      const got = (await t.engine('doc.tile', { docId: out.docId, channel: ch, level: 0, tx: 0, ty: 0 })).data;
      const want = decode(c.output.planes[ch].data, 8);
      let bad = 0;
      for (let i = 0; i < want.length; i++) if (got[i] !== want[i]) bad++;
      assert.equal(bad, 0, `${name} ${c.mask} plane ${ch}: ${bad} of ${want.length} differ`);
    }
  }
  t.close();
});

await test('Recorder: the lines ImageJ writes for FD Math, Custom Filter, Make Circular Selection, FFT Options… and the argument-less commands', async () => {
  const t = await fresh();
  const api = t.api('fft');
  const gen = (n, s) => ({ width: n, height: n, bitDepth: 8, data: Array.from({ length: n * n }, (_, i) => (i * s + (i >> 3)) & 255) });
  const a = await api.addDoc(imageOf(gen(16, 5), 'ra'), { placement: 'tab' });
  const b = await api.addDoc(imageOf(gen(16, 9), 'rb'), { placement: 'tab' });
  const R = t.recorder();
  await R.open();
  await t.runCommand('fftMath', { image1: a, operation: 'convolve', image2: b, title: 'Out', inverse: true });
  await t.runCommand('fftCircle', { radius: 6 });
  await t.runCommand('fftCircMasks');
  await t.runCommand('fftOptions', { fftWindow: true, rawPs: false, complex: true, doTransform: false });
  const text = R.text();
  const lines = text.split(String.fromCharCode(10)).map((x) => x.trim()).filter((x) => x.startsWith('run('));
  assert.ok(lines.includes('run("FD Math...", "image1=ra operation=Convolve image2=rb result=Out do");'), lines.join(' | '));
  assert.ok(lines.includes('run("Make Circular Selection...", "radius=6");'), lines.join(' | '));
  assert.ok(lines.includes('run("Show Circular Masks...");'), lines.join(' | '));
  assert.ok(lines.includes('run("FFT Options...", "fft complex");'), lines.join(' | '));
  R.close();
  t.close();
});

await test('Recorder: the keys of the jar for the five dialogs and FFT Options…', async () => {
  const t = await fresh();
  const M = vm.runInContext('IJMacroOptions', t.page);
  const C = vm.runInContext('IJMacroCmds', t.page);
  const keys = (id) => C.MACRO_COMMANDS[id].dialogs[0].keys;
  assert.deepEqual(JSON.parse(JSON.stringify(keys('fftMath'))), { image1: 'image1', operation: 'operation', image2: 'image2', title: 'result', inverse: 'do' });
  assert.deepEqual(JSON.parse(JSON.stringify(keys('fftOptions'))), { fftWindow: 'fft', rawPs: 'raw', complex: 'complex', doTransform: 'do' });
  assert.deepEqual(JSON.parse(JSON.stringify(keys('fftCircle'))), { radius: 'radius' });
  assert.equal(M.keyOf(['Image1: ', 'Operation:', 'Image2: ', 'Result:', 'Do inverse transform']).join(' '), 'image1 operation image2 result do');
  t.close();
});

console.log(`test_ij_pf_fft: ${passed} passed`);
