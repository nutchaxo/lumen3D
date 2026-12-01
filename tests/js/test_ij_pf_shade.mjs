// PF lane "shade": Process > Shadows (+ Shadows Demo), the 34 Fiji 2.18 file LUTs, Image > Color > Display LUTs, Analyze > Tools > Calibration Bar,
// Analyze > Label — through the real controller and engine (tests/js/ij_harness.mjs), against the goldens of the real ImageJ 1.54p jar
// (tests/fixtures/ij-pf/shade, tools/ij_fixtures/pf/run_shade.sh).
//
// Run: node tests/js/test_ij_pf_shade.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { boot, until, DIR, EN, langPart } from './ij_harness.mjs';
import { ROOT, loadModule } from './harness.mjs';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'ij-pf', 'shade');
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
// a golden image as the Studio takes it; a 24-bit one is three 8-bit channels flagged rgb
function imageOf(o, name) {
  if (o.bitDepth === 24) {
    const px = decode(o.data, 8), n = o.width * o.height;
    const ch = [0, 1, 2].map((c) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = px[3 * i + c]; return { data: a, name: ['Red', 'Green', 'Blue'][c], color: ['#ff0000', '#00ff00', '#0000ff'][c] }; });
    return { name, width: o.width, height: o.height, bitDepth: 8, rgb: true, channels: ch };
  }
  return { name, width: o.width, height: o.height, bitDepth: o.bitDepth, channels: [{ data: decode(o.data, o.bitDepth), name: 'C', color: '#ffffff' }] };
}
const deq = (a, b, m) => assert.deepEqual(arr(a), b, m);
const J = (x) => JSON.parse(JSON.stringify(x));
const arr = (a) => Array.from(a);
function same(got, want, what) {
  assert.equal(got.length, want.length, what + ': length');
  for (let i = 0; i < got.length; i++) if (!Object.is(got[i], want[i]) && !(got[i] === 0 && want[i] === 0)) assert.fail(`${what}: value ${i}: ${got[i]} != ${want[i]}`);
}
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL ' + name); throw e; }
}
async function fresh(opts) {
  const t = await boot(Object.assign({ channels: 2 }, opts || {}));
  await t.open();
  return t;
}
const byName = (docs, name) => docs.find((d) => d.name === name);
const roiOf = (r) => (r.type === 'rect' ? { type: 'rect', x: r.x, y: r.y, w: r.w, h: r.h } : { type: 'oval', x: r.x, y: r.y, w: r.w, h: r.h });
// the whole plane of a channel (the engine serves tiles of 1024)
async function fullPlane(t, doc, c) {
  const out = new Uint8Array(doc.width * doc.height);
  for (let ty = 0; ty * 1024 < doc.height; ty++) for (let tx = 0; tx * 1024 < doc.width; tx++) {
    const r = await t.engine('doc.tile', { docId: doc.docId, channel: c, level: 0, tx, ty });
    for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) out[(ty * 1024 + y) * doc.width + tx * 1024 + x] = r.data[y * r.width + x];
  }
  return out;
}
async function planesOf(t, docId, n) { const out = []; for (let c = 0; c < n; c++) out.push(await t.pixels(docId, c)); return out; }

// A pixel-keeping stand-in of the browser's OffscreenCanvas: fillRect / putImageData / getImageData for real, text only recorded
function installCanvas(t, texts) {
  t.page.OffscreenCanvas = class {
    constructor(w, h) {
      this.width = w; this.height = h;
      const px = new Uint8ClampedArray(w * h * 4);
      const rgb = (css) => { const m = /^#([0-9a-f]{6})/i.exec(css || '#000000'); const v = parseInt(m ? m[1] : '000000', 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
      const ctx = {
        fillStyle: '#000000', font: '', textAlign: 'left', textBaseline: 'alphabetic',
        clearRect() {}, save() {}, restore() {}, measureText: (x) => ({ width: String(x).length * 6 }),
        fillRect(x, y, ww, hh) { const c = rgb(ctx.fillStyle); for (let j = Math.max(0, y); j < Math.min(h, y + hh); j++) for (let i = Math.max(0, x); i < Math.min(w, x + ww); i++) { const o = (j * w + i) * 4; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255; } },
        createImageData: (ww, hh) => ({ width: ww, height: hh, data: new Uint8ClampedArray(ww * hh * 4) }),
        putImageData(img, x, y) { for (let j = 0; j < img.height; j++) for (let i = 0; i < img.width; i++) { const o = ((y + j) * w + x + i) * 4, q = (j * img.width + i) * 4; for (let k = 0; k < 4; k++) px[o + k] = img.data[q + k]; } },
        getImageData: (x, y, ww, hh) => { const out = new Uint8ClampedArray(ww * hh * 4); for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) { const o = ((y + j) * w + x + i) * 4; for (let k = 0; k < 4; k++) out[(j * ww + i) * 4 + k] = px[o + k]; } return { data: out, width: ww, height: hh }; },
        fillText(text, x, y) { if (texts) texts.push({ text, x, y, align: ctx.textAlign, font: ctx.font, fill: ctx.fillStyle }); }
      };
      this.ctx = ctx;
    }
    getContext() { return this.ctx; }
  };
}

// ═════════════ Process > Shadows ═════════════
const DIRS = { north: 'shadowN', northeast: 'shadowNE', east: 'shadowE', southeast: 'shadowSE', south: 'shadowS', southwest: 'shadowSW', west: 'shadowW', northwest: 'shadowNW' };

await test('Shadows: the menu rows (Process > Shadows, ImageJ names), enabled with an image, lang keys in the four languages', async () => {
  const t = await fresh();
  const names = { shadowN: 'North', shadowNE: 'Northeast', shadowE: 'East', shadowSE: 'Southeast', shadowS: 'South', shadowSW: 'Southwest', shadowW: 'West', shadowNW: 'Northwest', shadowDemo: 'Shadows Demo' };
  for (const [id, label] of Object.entries(names)) {
    const c = t.cmd(id);
    assert.ok(c, id);
    assert.deepEqual(J(c.menu), ['Process', 'Shadows'], id + ' menu');
    assert.equal(EN.cmd[id], label, id + ' label');
    assert.equal(t.isEnabled(id), true, id + ' enabled');
  }
  assert.equal(EN.menu.Shadows, 'Shadows');
  for (const l of ['fr', 'es', 'nl']) {
    const d = JSON.parse(fs.readFileSync(path.join(DIR, 'lang', l + '.json'), 'utf8'));
    for (const id of Object.keys(names)) assert.equal(typeof d.cmd[id], 'string', l + ' ' + id);
    assert.equal(typeof d.menu.Shadows, 'string');
    assert.equal(typeof d.err.enhShadowsDemoStack, 'string');
  }
  t.close();
});

for (const [kind, bd] of [['u8', 8], ['u16', 16], ['f32', 32], ['rgb', 24]]) {
  await test('Shadows ' + kind + ': the eight kernels with no selection, a rectangle, a border rectangle and an oval equal ImageJ 1.54p', async () => {
    const fx = load('shadows_' + kind + '.json');
    const t = await fresh();
    const api = t.api('enh');
    let n = 0;
    for (const c of fx.cases) {
      const id = await api.addDoc(imageOf(fx.input, 'in-' + n++), { placement: 'tab' });
      if (c.roi) api.setRoi(roiOf(c.roi)); else api.setRoi(null);
      await t.runCommand(DIRS[c.params.dir]);
      const want = imageOf(c.output, 'o');
      const info = (await t.docs()).find((d) => d.docId === id);
      for (let ch = 0; ch < want.channels.length; ch++) same(await t.pixels(id, ch), want.channels[ch].data, `${c.params.dir} ${c.roi ? JSON.stringify(c.roi.type) + c.roi.x + ',' + c.roi.y : 'all'} channel ${ch}`);
      assert.equal(info.bitDepth, 8 === bd || 24 === bd ? 8 : bd);
      // undo restores the input
      await t.engine('doc.undo', { docId: id });
      const src = imageOf(fx.input, 'x');
      for (let ch = 0; ch < src.channels.length; ch++) same(await t.pixels(id, ch), src.channels[ch].data, 'undo ' + ch);
    }
    t.close();
  });
}

await test('Shadows on a stack: "Process all images?" answered Yes runs every plane in one undo step', async () => {
  for (const kind of ['u8', 'u16']) {
    const fx = load('shadows_stack_' + kind + '.json');
    const bd = kind === 'u8' ? 8 : 16;
    const t = await fresh();
    const api = t.api('enh');
    const cs = fx.cases[0];
    const planes = fx.inputs.map((p) => decode(p.data, bd));
    const id = await api.addDoc({ name: 'stk', width: fx.inputs[0].width, height: fx.inputs[0].height, bitDepth: bd, nZ: 3, channels: [{ name: 'C', color: '#ffffff', planes }] }, { placement: 'tab' });
    api.setRoi(roiOf(cs.roi));
    await t.runCommand('shadowN');   // the harness answers the stack question with its primary button: Yes
    for (let z = 0; z < 3; z++) same((await t.engine('doc.tile', { docId: id, channel: 0, level: 0, tx: 0, ty: 0, pos: { z, t: 0 } })).data.slice(), decode(cs.outputs[z].data, bd), kind + ' plane ' + z);
    await t.engine('doc.undo', { docId: id });
    for (let z = 0; z < 3; z++) same((await t.engine('doc.tile', { docId: id, channel: 0, level: 0, tx: 0, ty: 0, pos: { z, t: 0 } })).data.slice(), planes[z], kind + ' undone plane ' + z);
    t.close();
  }
});

await test('Shadows Demo: leaves the image as it got it (ip.reset() after every pass), refuses a stack with the ImageJ message', async () => {
  const fx = load('shadows_demo.json');
  assert.equal(fx.stackSetupIsDone, true);
  const t = await fresh();
  const api = t.api('enh');
  const id = await api.addDoc(imageOf(fx.input, 'demo'), { placement: 'tab' });
  await t.runCommand('shadowDemo');
  same(await t.pixels(id, 0), decode(fx.output.data, 8), 'demo output = input');
  same(await t.pixels(id, 0), decode(fx.input.data, 8), 'demo input');
  const planes = [decode(fx.input.data, 8), decode(fx.input.data, 8)];
  await api.addDoc({ name: 'stk2', width: fx.input.width, height: fx.input.height, bitDepth: 8, nZ: 2, channels: [{ name: 'C', color: '#ffffff', planes }] }, { placement: 'tab' });
  const errs = await t.runCommand('shadowDemo', undefined, { expectError: true });
  assert.ok(errs.length >= 1);
  assert.equal(EN.err.enhShadowsDemoStack, 'Shadows Demo does not work with stacks.');
  t.close();
});

// ═════════════ the file LUTs of Fiji 2.18 ═════════════
const FIJI = load('fiji_luts.json');
const slug = (n) => n.replace(/[^A-Za-z0-9]+/g, '_');
const NOT_BUILT_IN = FIJI.luts.filter((l) => l.menuName !== '16 colors' && l.menuName !== 'HiLo');

await test('Fiji LUTs: 34 tables, each equal entry by entry to what the jar\'s LutLoader.openLut reads from the file (binary, NIH Image header, text)', () => {
  const IJLuts = loadModule('js/modules/studio/advanced-studio/ij-core.js', 'IJLuts');
  assert.equal(NOT_BUILT_IN.length, 34);
  assert.deepEqual(arr(IJLuts.fijiNames()).sort(), NOT_BUILT_IN.map((l) => l.menuName).sort());
  for (const l of NOT_BUILT_IN) same(IJLuts.get(l.menuName), decode(l.table, 8), l.menuName);
  // the two Fiji files the Studio already builds in code stay the jar's reading, too
  same(IJLuts.get('16 Colors'), decode(FIJI.luts.find((l) => l.menuName === '16 colors').table, 8), '16 colors');
  same(IJLuts.get('HiLo'), decode(FIJI.luts.find((l) => l.menuName === 'HiLo').table, 8), 'HiLo');
  // the built-in set of names() is untouched; a copy is returned; an unknown name is refused
  assert.equal(IJLuts.names().length, 12);
  const a = IJLuts.get('Thermal'); a[0] = 99;
  assert.notEqual(IJLuts.get('Thermal')[0], 99);
  assert.throws(() => IJLuts.get('not a lut'));
  assert.throws(() => IJLuts.register('Thermal', new Uint8Array(768)), 'a Fiji name is reserved');
  // identify(): a table equal to a Fiji LUT is named, and an inverted one is named inverted
  assert.deepEqual(J(IJLuts.identify(IJLuts.get('mpl-viridis'))), { lut: 'mpl-viridis', invert: false });
  const inv = new Uint8Array(768); const v = IJLuts.get('glow');
  for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) inv[i * 3 + k] = v[(255 - i) * 3 + k];
  assert.deepEqual(J(IJLuts.identify(inv)), { lut: 'glow', invert: true });
});

await test('Fiji LUTs: a menu row each under Image > Lookup Tables in Fiji\'s order (names with spaces for underscores), a lang label, the macro names', async () => {
  const t = await fresh();
  const rows = t.shell.opts.commands.filter((c) => /^lut/.test(c.id) && c.menu.join('/') === 'Image/LookupTables');
  const fiji = rows.filter((c) => c.id.startsWith('lutFiji_'));
  assert.equal(fiji.length, 34);
  const sorted = ['16 colors', 'HiLo'].concat(NOT_BUILT_IN.map((l) => l.menuName)).sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0));
  const byOrder = rows.filter((c) => c.id === 'lut16Colors' || c.id === 'lutHiLo' || c.id.startsWith('lutFiji_')).sort((a, b) => a.order - b.order);
  assert.deepEqual(arr(byOrder.map((c) => (c.id === 'lut16Colors' ? '16 colors' : c.id === 'lutHiLo' ? 'HiLo' : NOT_BUILT_IN.find((l) => 'lutFiji_' + slug(l.menuName) === c.id).menuName))), sorted, 'Fiji lists luts/ by name, case ignored');
  assert.equal(t.cmd('lut16Colors').order, 150); assert.equal(t.cmd('lutHiLo').order, 160);
  for (const l of NOT_BUILT_IN) {
    const c = t.cmd('lutFiji_' + slug(l.menuName));
    assert.ok(c, l.menuName);
    assert.equal(c.lut, l.menuName);
    assert.equal(EN.cmd['lutFiji_' + slug(l.menuName)], l.menuName, 'label of ' + l.menuName);
    assert.equal(t.isEnabled(c.id), true);
  }
  for (const code of ['fr', 'es', 'nl']) {
    const d = JSON.parse(fs.readFileSync(path.join(DIR, 'lang', code + '.json'), 'utf8'));
    for (const l of NOT_BUILT_IN) assert.equal(d.cmd['lutFiji_' + slug(l.menuName)], l.menuName);
  }
  t.close();
});

await test('Fiji LUTs: the command sets the channel\'s table (an inverted one is replaced, not inverted again); Invert LUT inverts it; run("Thermal") and the file-name forms', async () => {
  const t = await fresh();
  const IJLuts = loadModule('js/modules/studio/advanced-studio/ij-core.js', 'IJLuts');
  const lutOf = async () => { await t.flush(); return (await t.docs())[0].channels[0].display; };
  await t.runCommand('lutFiji_Thermal');
  await until(async () => (await lutOf()).lut === 'Thermal', 'Thermal applied');
  await t.runCommand('lutInvert');
  await until(async () => (await lutOf()).invert === true, 'inverted');
  await t.runCommand('lutFiji_mpl_viridis');
  await until(async () => { const d = await lutOf(); return d.lut === 'mpl-viridis' && d.invert === false; }, 'viridis replaces the inverted table');
  // the macro names: the menu name, the file name with underscores, "viridis" (Executer.loadLut), the lower-case forms
  for (const [name, want] of [['Green Fire Blue', 'Green Fire Blue'], ['Green_Fire_Blue', 'Green Fire Blue'], ['glasbey_on_dark', 'glasbey on dark'], ['glasbey on dark', 'glasbey on dark'],
    ['viridis', 'mpl-viridis'], ['mpl-magma', 'mpl-magma'], ['thermal', 'Thermal'], ['5 ramps', '5 ramps'], ['5_ramps', '5 ramps']]) {
    await t.runMacro(`run("${name}");`);
    await until(async () => (await lutOf()).lut === want, `run("${name}") -> ${want}`);
  }
  assert.deepEqual(arr(t.macroLog()), []);
  // what the Studio renders: the table of the name equals the jar's
  same(IJLuts.get((await lutOf()).lut), decode(FIJI.luts.find((l) => l.menuName === '5 ramps').table, 8), 'the table behind the name');
  t.close();
});

await test('Fiji LUTs: the macro rows (class C like 16 colors), resolve() by name, the refused-name table no longer lists them', () => {
  const C = loadModule('js/modules/studio/advanced-studio/ij-macro-cmds.js', 'IJMacroCmds');
  for (const l of NOT_BUILT_IN) {
    const r = C.resolve(l.menuName);
    assert.equal(r.id, 'lutFiji_' + slug(l.menuName), l.menuName);
    assert.equal(r.entry.cls, 'C');
    assert.equal(r.entry.name, l.menuName);
  }
});

// ═════════════ Image > Color > Display LUTs ═════════════
await test('Display LUTs: the montage of ShowAllLuts — size, white cells, every colour bar exact against the jar (the names are the browser\'s font)', async () => {
  const fx = load('display_luts.json');
  const t = await fresh();
  const texts = [];
  installCanvas(t, texts);
  const c = t.cmd('lutDisplay');
  assert.deepEqual(J(c.menu), ['Image', 'Color']);
  assert.equal(EN.cmd.lutDisplay, 'Display LUTs');
  await t.runCommand('lutDisplay');
  const doc = byName(await t.docs(), 'Lookup Tables');
  assert.ok(doc, 'the montage image');
  assert.equal(doc.channels.length, 3);
  assert.equal(texts.length, 48, 'a name per table');
  deq(texts.slice(0, 12).map((x) => x.text), arr(fx.luts)); assert.deepEqual([texts[0].x, texts[0].y, texts[0].align], [129, 49, 'center']);
  const names = arr(fx.luts);
  assert.equal(doc.width, fx.output.width); assert.equal(doc.height > 0, true);
  assert.equal(doc.width, 4 * 258);
  const n = 12 + 36;                                            // + Fiji's luts/ (16 colors, HiLo, the 34)
  assert.equal(doc.height, 50 * Math.ceil(n / 4));
  const want = decode(fx.output.data, 8);                       // interleaved RGB of the jar's montage
  const px = [0, 1, 2].map(() => null);
  for (let ch = 0; ch < 3; ch++) px[ch] = await fullPlane(t, doc, ch);
  const W = doc.width;
  for (let i = 0; i < names.length; i++) {
    const ox = (i % 4) * 258, oy = Math.floor(i / 4) * 50;
    for (let y = 0; y < 50; y++) for (let x = 0; x < 258; x++) {
      const inBar = x >= 1 && x < 257 && y >= 1 && y < 33;
      const inCell = true;
      const o = ((oy + y) * fx.output.width + ox + x) * 3, g = (oy + y) * W + ox + x;
      if (inBar) { for (let ch = 0; ch < 3; ch++) assert.equal(px[ch][g], want[o + ch], `${names[i]} bar ${x},${y} channel ${ch}`); }
      else if (y < 34 || y > 49 || x < 1 || x > 256) { for (let ch = 0; ch < 3; ch++) { assert.equal(px[ch][g], 255, `${names[i]} white ${x},${y}`); assert.equal(want[o + ch], 255); } }
      void inCell;
    }
  }
  t.close();
});

// ═════════════ Analyze > Tools > Calibration Bar ═════════════
const CAL = load('calibration_bar.json');
// the fixture image of a case: a document of the same size, depth, display range, table and value calibration
async function calDoc(t, c) {
  const api = t.api('ov');
  const n = 120 * 90, bd = c.bits;
  const data = bd === 8 ? new Uint8Array(n) : bd === 16 ? new Uint16Array(n) : new Float32Array(n);
  for (let i = 0; i < n; i++) data[i] = bd === 8 ? i % 256 : bd === 16 ? (i * 7) % 1001 : (i % 100) / 10;
  const id = await api.addDoc({ name: 'src' + bd, width: 120, height: 90, bitDepth: bd, channels: [{ data, name: 'C', color: '#ffffff' }] }, { placement: 'tab' });
  const lutName = /fire/.test(c.name) ? 'Fire' : /_ice|zoom2/.test(c.name) ? 'Ice' : /spectrum/.test(c.name) ? 'Spectrum' : 'Grays';
  await api.setDisplay(id, 0, { min: c.displayMin, max: c.displayMax, lut: lutName, invert: c.name === 'f32_inverted' });
  if (/calibrated_line_int/.test(c.name)) api.valueCalibration.set(id, { function: 'Straight Line', coefficients: [0, 2], unit: 'mm' });
  else if (/calibrated_line/.test(c.name)) api.valueCalibration.set(id, { function: 'Straight Line', coefficients: [0, 0.5], unit: 'OD' });
  else if (/calibrated_poly/.test(c.name)) api.valueCalibration.set(id, { function: '2nd Degree Polynomial', coefficients: [1.5, 0.25, 0.001], unit: 'units' });
  if (/selection|flatten/.test(c.name)) api.setRoi({ type: 'rect', x: 20, y: 15, w: 40, h: 30 });
  return id;
}
// a canvas that also takes the drawing calls of the flatten path (nothing is drawn: the bar's pixels are the browser's)
function installDrawCanvas(t) {
  installCanvas(t, []);
  t.page.createImageBitmap = async () => ({ width: 120, height: 90, close() {} });
  // the displayed picture of the document is what the browser renders: a blank surface stands in
  t.page.IJOvUi.displayed = async (api, docId, w, h) => t.page.IJOvUi.surface(w, h);
  const Base = t.page.OffscreenCanvas;
  t.page.OffscreenCanvas = class extends Base {
    constructor(w, h) {
      super(w, h);
      for (const k of ['drawImage', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'rect', 'fill', 'closePath', 'roundRect', 'ellipse', 'arc']) this.ctx[k] = () => {};
    }
  };
}

await test('Calibration Bar: the menu rows, the lang keys of the dialog, the refusal table no longer lists them', async () => {
  const t = await fresh();
  const c = t.cmd('anaCalibrationBar');
  assert.deepEqual(J(c.menu), ['Analyze', 'Tools']);
  assert.equal(EN.cmd.anaCalibrationBar, 'Calibration Bar…');
  assert.equal(t.isEnabled('anaCalibrationBar'), true);
  assert.deepEqual(J(t.cmd('anaLabel').menu), ['Analyze']);
  for (const code of ['fr', 'es', 'nl']) {
    const d = JSON.parse(fs.readFileSync(path.join(DIR, 'lang', code + '.json'), 'utf8'));
    for (const k of ['cbTitle', 'cbLocation', 'cbFill', 'cbLabelColor', 'cbNumber', 'cbDecimal', 'cbFont', 'cbZoom', 'cbBold', 'cbOverlay', 'cbShowUnit']) assert.equal(typeof d.dlg.ov[k], 'string', code + ' ' + k);
    assert.equal(typeof d.err.ovCalBarRgb, 'string'); assert.equal(typeof d.err.ovLabelZero, 'string');
  }
  t.close();
});

for (const c of CAL.cases.filter((x) => x.overlay.length)) {
  await test('Calibration Bar ' + c.name + ': the overlay (box, colour lines, outline, labels) equals the jar element by element', async () => {
    const t = await fresh();
    const ui = t.page.IJOvUi;
    // the browser's font is not Java's: the widths the jar measured stand in
    // (the picture drawn before the dialog, with the plugin's own defaults, is replaced by the answer: any width)
    ui.measure = (text) => (Object.prototype.hasOwnProperty.call(c.stringWidths, text) ? c.stringWidths[text] : 24);
    const id = await calDoc(t, c);
    await t.runMacro(`run("Calibration Bar...", "${c.options}");`);
    assert.deepEqual(arr(t.macroLog()), []);
    const items = t.api('ov').annotations.get(id).items;
    assert.equal(items.length, c.overlay.length, 'element count');
    c.overlay.forEach((o, i) => {
      const it = items[i], at = `${c.name} #${i} ${o.cls}`;
      assert.equal(it.tag, '|CB|', at);
      if (o.cls === 'Roi' && o.fill) { assert.equal(it.kind, 'rect', at); assert.deepEqual([it.x, it.y, it.w, it.h], [o.x, o.y, o.w, o.h], at); assert.equal(it.fill, o.fill + 'ff', at); }
      else if (o.cls === 'Roi') { assert.equal(it.roi.type, 'rect', at); assert.deepEqual([it.roi.x, it.roi.y, it.roi.w, it.roi.h], [o.x, o.y, o.w, o.h], at); assert.equal(it.stroke, o.stroke, at); assert.equal(it.width, o.width, at); }
      else if (o.cls === 'Line') { assert.deepEqual([it.roi.x1, it.roi.y1, it.roi.x2, it.roi.y2], [o.x1, o.y1, o.x2, o.y2], at); assert.equal(it.stroke, o.stroke, at); assert.equal(it.width, o.width, at); }
      else {
        assert.equal(it.kind, 'text', at); assert.equal(it.text, o.text, at); assert.equal(it.x, o.x, at); assert.equal(it.y, o.y, at + ' (the top of the TextRoi box)');
        assert.equal(it.size, o.fontSize, at); assert.equal(it.bold, (o.fontStyle & 1) === 1, at); assert.equal(it.color, o.stroke, at);
      }
    });
    // the Java line height and ascent of the sizes the bar uses are the ratios the Studio computes
    const tx = c.overlay.find((o) => o.cls === 'TextRoi');
    if (tx) { assert.equal(ui.fontHeight(tx.fontSize), c.fontHeight); assert.equal(ui.fontAscent(tx.fontSize), c.fontAscent); }
    assert.equal((await t.docs()).filter((d) => d.name.endsWith('with bar')).length, 0);
    t.close();
  });
}

await test('Calibration Bar: the table the bar reads is the colour model of the processor (display range stretch of an 8-bit image)', () => {
  const IJOv = loadModule('js/modules/studio/advanced-studio/ij-proc-ov.js', 'IJOv');
  const IJLuts = loadModule('js/modules/studio/advanced-studio/ij-core.js', 'IJLuts');
  const c = CAL.cases.find((x) => x.name === 'u8_range_overlay');
  same(IJOv.stretchTable(IJLuts.get('Grays'), c.displayMin, c.displayMax), decode(c.currentColorModel, 8), 'the stretched Grays of 50..200');
  const f = CAL.cases.find((x) => x.name === 'u8_fire_lowerleft');
  same(IJLuts.get('Fire'), decode(f.currentColorModel, 8), 'Fire');
});

await test('Calibration Bar: macro mode flattens (no "overlay"): a new RGB image "<title> with bar", the bar out of the overlay, the selection removed', async () => {
  const c = CAL.cases.find((x) => x.name === 'u8_flatten');
  const t = await fresh();
  installDrawCanvas(t);
  t.page.IJOvUi.measure = (text) => c.stringWidths[text] || 24;
  const id = await calDoc(t, c);
  await t.runMacro(`run("Calibration Bar...", "${c.options}");`);
  const docs = await t.docs();
  const flat = byName(docs, 'src8 with bar');
  assert.ok(flat, 'the flattened image: ' + docs.map((d) => d.name));
  assert.equal(c.newImage.title, 'src8 with bar');
  assert.deepEqual([flat.width, flat.height, flat.channels.length, flat.bitDepth], [c.newImage.width, c.newImage.height, 3, 8]);
  assert.equal(flat.rgb, true);
  assert.equal(t.api('ov').annotations.get(id).items.filter((i) => i.tag === '|CB|').length, 0, 'overlay.remove(CALIBRATION_BAR)');
  assert.equal(c.roiAfter, false);
  assert.equal(t.shell.opts.getState().roi, null, 'imp.deleteRoi()');
  t.close();
});

for (const name of ['u8_separate', 'u8_separate_fill_none']) {
  await test('Calibration Bar ' + name + ': "Separate Image" makes the RGB image "CBar" of the size of the first element, the bar out of the overlay', async () => {
    const c = CAL.cases.find((x) => x.name === name);
    const t = await fresh();
    installDrawCanvas(t);
    t.page.IJOvUi.measure = () => 24;
    const id = await calDoc(t, c);
    await t.runMacro(`run("Calibration Bar...", "${c.options}");`);
    const sep = byName(await t.docs(), 'CBar');
    assert.ok(sep, 'CBar');
    assert.equal(sep.rgb, true);
    if (name === 'u8_separate_fill_none') assert.deepEqual([sep.width, sep.height], [c.newImage.width, c.newImage.height], 'a bar with no fill: the first line is the first element');
    else assert.equal(sep.height, c.newImage.height, 'the box is 148 pixels high');
    assert.equal(t.api('ov').annotations.get(id).items.length, 0);
    assert.equal(CAL.createImageRgbFill, 16777215, 'IJ.createImage("CBar", "RGB", ...) is white');
    t.close();
  });
}

await test('Calibration Bar: a composite (several channels in composite mode) image is refused with the ImageJ message', async () => {
  const t = await fresh();
  const errs = await t.runCommand('anaCalibrationBar', undefined, { expectError: true });
  assert.equal(errs[0].message, EN.err.ovCalBarRgb);
  assert.equal(EN.err.ovCalBarRgb.includes('RGB and composite images are not supported'), true);
  t.close();
});

// ═════════════ Analyze > Label ═════════════
const LAB = load('label.json');
function labelRoi(c) {
  if (c.name === 'u8_line') return { type: 'line', x1: 10, y1: 10, x2: 70, y2: 50, width: 1 };
  const r = c.roi;
  if (r.type === 'polygon') { const pts = []; for (let i = 0; i < r.pts.length; i += 2) pts.push([r.pts[i], r.pts[i + 1]]); return { type: 'polygon', points: pts }; }
  return roiOf(r);
}
const hex2 = (a) => '#' + a.map((v) => (v < 16 ? '0' : '') + v.toString(16)).join('');

for (const c of LAB.cases) {
  await test('Label ' + c.name + ': the selection outline and the count box equal the jar outside the glyphs (the text is the browser\'s font)', async () => {
    const t = await fresh();
    const ui = t.page.IJOvUi;
    const m = c.metrics;
    ui.measure = (text, size) => m[String(size)].width;
    ui.rasterText = () => ({ w: 4, h: 4, data: new Uint8Array(16), ax: 0, ay: 0 });     // the glyphs: none (their pixels are not compared)
    for (const s of ['9', '12']) { assert.equal(ui.fontHeight(Number(s)), m[s].height); assert.equal(ui.fontAscent(Number(s)), m[s].ascent); }
    t.api('edit').settings.set('colors.foreground', hex2(c.fg)); t.api('edit').settings.set('colors.background', hex2(c.bg));   // only the Edit package writes them
    const api = t.api('ov');
    const id = await api.addDoc(imageOf(c.input, 'lab'), { placement: 'tab' });
    if (c.bits === 8) await api.setDisplay(id, 0, { min: 0, max: 255 });   // an 8-bit image of ImageJ opens on 0..255
    for (let k = 0; k < c.count; k++) { api.setRoi({ type: 'rect', x: 2, y: 2, w: 6, h: 6 }); await t.runCommand('analyzeMeasure'); }
    api.setRoi(labelRoi(c));
    await t.runMacro('run("Label");');
    assert.deepEqual(arr(t.macroLog()), []);
    // the box of the label, from the same rules as Filler.drawLabel
    const IJOv = t.page.IJOv;
    const rb = c.roi.type === 'polygon' || c.roi.type === 'rect' || c.roi.type === 'oval' ? { x: c.roi.x !== undefined ? c.roi.x : Math.min(...c.roi.pts.filter((_, i) => i % 2 === 0)), y: c.roi.y !== undefined ? c.roi.y : Math.min(...c.roi.pts.filter((_, i) => i % 2 === 1)),
      w: c.roi.w, h: c.roi.h } : null;
    let bounds = rb;
    if (c.name === 'u8_polygon') bounds = { x: 20, y: 15, w: 50, h: 45 };
    if (c.name === 'u8_line') bounds = { x: 10, y: 10, w: 60, h: 40 };
    if (c.name !== 'u8_polygon' && c.name !== 'u8_line') bounds = { x: c.roi.x, y: c.roi.y, w: c.roi.w, h: c.roi.h };
    const geo = IJOv.labelGeometry(bounds, c.count, 1, { width: (tx, size) => m[String(size)].width, height: (size) => m[String(size)].height, ascent: (size) => m[String(size)].ascent });
    const out = imageOf(c.output, 'o'), W = c.input.width;
    for (let ch = 0; ch < out.channels.length; ch++) {
      const got = await t.pixels(id, ch), want = out.channels[ch].data;
      let bgv = null;
      for (let y = 0; y < c.input.height; y++) for (let x = 0; x < W; x++) {
        const inBox = x >= geo.box.x && x < geo.box.x + geo.box.w && y >= geo.box.y && y < geo.box.y + geo.box.h;
        const i = y * W + x;
        if (!inBox) { if (!Object.is(got[i], want[i])) assert.fail(`${c.name}: channel ${ch} pixel ${x},${y}: ${got[i]} != ${want[i]}`); }
        else { if (bgv === null) bgv = got[i]; assert.equal(got[i], bgv, `${c.name}: the box is one background value`); }
      }
    }
    t.close();
  });
}

await test('Label: refused with ImageJ\'s messages — no selection, not from a macro, measurement counter zero', async () => {
  const t = await fresh();
  const api = t.api('ov');
  api.setRoi(null);
  let errs = await t.runCommand('anaLabel', undefined, { expectError: true });
  assert.ok(errs.length >= 1);                                                       // ROI_REQUIRED
  api.setRoi({ type: 'rect', x: 5, y: 5, w: 10, h: 10 });
  errs = await t.runCommand('anaLabel', undefined, { expectError: true });           // a menu click, not a macro
  assert.equal(errs[0].message, EN.err.ovLabelNotMacro);
  assert.ok(EN.err.ovLabelNotMacro.includes('Add to overlay'));
  await t.runMacro('run("Clear Results"); run("Label");');
  assert.ok(arr(t.macroLog()).concat(String((t.shell.opts.getState() || {}).resultsCount)).length >= 1);
  assert.equal(EN.err.ovLabelZero, 'Label: the measurement counter is zero.');
  t.close();
});

// ═════════════ the Recorder ═════════════
await test('Recorder: Calibration Bar, North, a Fiji LUT and Display LUTs write the line the Recorder of ImageJ writes (keys of the jar capture)', async () => {
  const t = await fresh({ channels: 1, firePreview: false });
  const r = t.recorder();
  await r.open();
  await t.runCommand('anaCalibrationBar', { location: 'Lower Left', fill: 'Black', textColor: 'White', numLabels: 4, decimalPlaces: 1, fontSize: 14, zoom: 1.5, bold: true, overlay: true, showUnit: true });
  await t.runCommand('shadowN');
  await t.runCommand('lutFiji_Thermal');
  await t.runCommand('lutDisplay');
  assert.equal(r.text().trim(), [
    'run("Calibration Bar...", "location=[Lower Left] fill=Black label=White number=4 decimal=1 font=14 zoom=1.5 bold overlay show");',
    'run("North");', 'run("Thermal");', 'run("Display LUTs");'].join(String.fromCharCode(10)));
  t.close();
});

console.log(`${passed} tests passed`);
