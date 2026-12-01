// Package PF, lane 3d: Process > Filters > Gaussian Blur 3D / Median 3D / Mean 3D / Minimum 3D / Maximum 3D / Variance 3D and
// Image > Stacks > 3D Project against the ImageJ 1.54p golden fixtures of tests/fixtures/ij-pf/3d (tools/ij_fixtures/pf/run_3d.sh):
//   1. every case of the fixtures runs through the REAL op specs (view -> run -> result) and is compared with what ImageJ produced, slice by
//      slice (pixels bit-exact), with the dimensions, the display range of the filtered channels, the calibration and the display mode;
//      a case ImageJ refused (`thrown`) must make the op throw;
//   2. each command through the real controller and engine (menu row, dialog, run, undo, the macro run() and the Recorder line).
//
// Known deviation from the jar (recorded here, not hidden): Projector's zScale converts the SOURCE image to 8 bits in place when it is 16 / 32-bit
// (IJ.run(imp, "8-bit", "")); the Studio leaves the source alone (the projection is the same).
//
// Run: node tests/js/test_ij_pf_3d.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';
import { loadContext, readFx, viewOfStack, makeIo, sigOfStack, sigOfImage, diffSig, parseOpts, makeTester, assert } from './ij_stk_support.mjs';

const FX = path.join(ROOT, 'tests', 'fixtures', 'ij-pf', '3d');
if (!fs.existsSync(FX)) { console.log('SKIP tests/fixtures/ij-pf/3d is absent'); process.exit(0); }
const T = makeTester('test_ij_pf_3d');
const ctx = loadContext(['ij-core.js', 'ij-analysis.js', 'ij-proc-shared.js', 'ij-proc-filters.js', 'ij-proc-stk.js']);
const R = ctx.IJOpRegistry;

const KINDS = { 'Median 3D...': 'median', 'Mean 3D...': 'mean', 'Minimum 3D...': 'min', 'Maximum 3D...': 'max', 'Variance 3D...': 'var' };
const METHODS = { 'Nearest Point': 'nearest', 'Brightest Point': 'brightest', 'Mean Value': 'mean' };

/** [{ op, params }] of one fixture case, from ImageJ's command and macro options. */
function stepOf(command, o, view) {
  if (command === 'Gaussian Blur 3D...') return { op: 'gaussianBlur3d', params: { x: +o.x, y: +o.y, z: +o.z } };
  if (KINDS[command]) return { op: 'filters3d', params: { kind: KINDS[command], x: +o.x, y: +o.y, z: +o.z } };
  if (command === '3D Project...') {
    const pw = view.calibration.pixelWidth > 0 ? view.calibration.pixelWidth : 1;
    const slice = +o.slice;
    return {
      op: 'stkProject3d', slice,
      params: { method: METHODS[o.projection], axis: o.axis[0].toLowerCase(), interval: slice / pw, initial: +o.initial, total: +o.total, rotation: +o.rotation, lower: +o.lower,
        upper: +o.upper, opacity: +o.opacity, surface: 100 - +o.surface, interior: 100 - +o.interior, interpolate: !!o.interpolate, allFrames: !!o.all && view.nT > 1 }
    };
  }
  throw new Error('unknown command ' + command);
}

/** The view the op runs on: ImageJ writes the dialog's slice spacing into the image's calibration before the projection. */
function viewFor(S, step) {
  const v = viewOfStack(S);
  if (step.slice === undefined) return v;
  return Object.freeze(Object.assign({}, v, { calibration: Object.freeze(Object.assign({}, v.calibration, { pixelDepth: step.slice })) }));
}

function displayDiff(img, S) {
  const out = [];
  img.channels.forEach((c, i) => {
    const want = S.displayRanges[Math.min(i, S.displayRanges.length - 1)];
    if (!c.display || !(want[0] < want[1])) return;
    const g = [Math.fround(c.display.min), Math.fround(c.display.max)], w = [Math.fround(want[0]), Math.fround(want[1])];
    if (!Object.is(g[0], w[0]) || !Object.is(g[1], w[1])) out.push(`display of channel ${i + 1}: got ${g}, want ${w}`);
  });
  return out;
}

async function runCase(file, c, S, command, roi) {
  const o = parseOpts(c.options);
  const probe = stepOf(command, o, viewOfStack(S));
  const view = viewFor(S, probe);
  const spec = R.get(probe.op);
  let params = probe.params;
  if (spec.resolve) params = spec.resolve(view, params);
  if (spec.validate) { try { spec.validate(params, { width: view.width, height: view.height, bitDepth: view.bitDepth, channels: view.channels.length }); } catch (e) { if (c.thrown) return; throw e; } }
  const io = makeIo([view]);
  io.roiMask = () => null;
  let res, err = null;
  try { res = await spec.run(view, params, roi || null, io); } catch (e) { err = e; }
  if (c.thrown) { assert.ok(err, 'ImageJ refused this case (' + c.thrown + ') and the op did not throw'); return; }
  if (err) throw err;
  if (probe.op === 'stkProject3d') {
    assert.equal(res.length, 1);
    const want = c.created[0];
    const d = diffSig(sigOfImage(res[0], view.calibration), sigOfStack(want), { noHyper: false });
    assert.deepEqual(d, [], 'created image ' + want.title);
    assert.equal(res[0].name, want.title, 'title');
    return;
  }
  if (!c.self) {
    // ImageJ left the image as it was: nothing returned, or the very same pixels (a 3D filter of radius 0 rewrites every voxel unchanged)
    if (res) assert.deepEqual(diffSig(sigOfImage(res, view.calibration), sigOfStack(S), { noCal: true }), [], 'the image must be unchanged');
    return;
  }
  assert.ok(res, 'the op changed nothing but ImageJ did');
  const d = diffSig(sigOfImage(res, view.calibration), sigOfStack(c.self), { noCal: true, noLabels: false });
  assert.deepEqual(d, [], 'pixels');
  assert.deepEqual(displayDiff(res, c.self), []);
}

const files = fs.readdirSync(FX).filter((f) => f.endsWith('.json')).sort();
for (const f of files) {
  const fx = readFx(path.join(FX, f));
  if (fx.error) { console.error('fixture error ' + f + ': ' + fx.error); process.exit(1); }
  for (const c of fx.cases) {
    await T.test(f.replace('.json', '') + ' [' + c.options.slice(0, 60) + ']', () => runCase(f, c, fx.input, fx.command, fx.roi));
  }
}

// ═════════════ the commands: menu, dialog, run, undo, macro run(), Recorder ═════════════
const { boot, EN } = await import('./ij_harness.mjs');
const fxOf = (name) => readFx(path.join(FX, name + '.json'));
const J = (x) => JSON.parse(JSON.stringify(x));
function imageOf(S, name) {
  const v = viewOfStack(S);
  return {
    name: name || S.title, width: S.width, height: S.height, bitDepth: v.bitDepth, nZ: v.nZ, nT: v.nT, hyperstack: v.hyperstack, rgb: S.bitDepth === 24, calibration: J(v.calibration),
    channels: v.channels.map((c) => ({ name: c.name, color: c.color, planes: c.planes.slice() })),
    mode: v.nC > 1 ? v.mode : undefined
  };
}
/** Every plane of one channel of a document (z fastest), read through the engine. */
async function planesOf(t, info, c = 0) {
  const out = [];
  for (let tt = 0; tt < (info.nT || 1); tt++) for (let z = 0; z < (info.nZ || 1); z++) out.push(Array.from((await t.engine('doc.tile', { docId: info.docId, channel: c, level: 0, tx: 0, ty: 0, pos: { z, t: tt } })).data));
  return out;
}
const wantPlanes = (S, c = 0) => sigOfStack(S).slices.filter((_, n) => n % S.dims.c === c).map((s) => s[0]);
const lastDialog = (t) => t.log.dialogSpecs[t.log.dialogSpecs.length - 1];
const docOf = async (t, id) => (await t.docs()).find((d) => d.docId === id);

await T.test('commands: menu rows, labels, enabled(), the lang part in four languages', async () => {
  const t = await boot({ channels: 1 });
  await t.open();
  const rows = [['filtGauss3d', ['Process', 'Filters'], 110, 'Gaussian Blur 3D…'], ['filtMedian3d', ['Process', 'Filters'], 120, 'Median 3D…'], ['filtMean3d', ['Process', 'Filters'], 130, 'Mean 3D…'],
    ['filtMin3d', ['Process', 'Filters'], 140, 'Minimum 3D…'], ['filtMax3d', ['Process', 'Filters'], 150, 'Maximum 3D…'], ['filtVar3d', ['Process', 'Filters'], 160, 'Variance 3D…'],
    ['stackProject3d', ['Image', 'Stacks'], 105, '3D Project…']];
  for (const [id, menu, order, label] of rows) {
    const c = t.cmd(id);
    assert.ok(c, id);
    assert.deepEqual(J(c.menu), menu, id); assert.equal(c.order, order, id); assert.equal(EN.cmd[id], label, id); assert.equal(t.isEnabled(id), true, id);
  }
  assert.equal(t.cmd('filtGauss3d').separatorBefore, true);
  for (const l of ['fr', 'es', 'nl']) {
    const lang = JSON.parse(fs.readFileSync(path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio', 'lang', l + '.json'), 'utf8'));
    for (const id of rows.map((r) => r[0])) assert.ok(lang.cmd[id], l + ' cmd.' + id);
    for (const k of Object.keys(EN.dlg.flt.f3d)) assert.ok(lang.dlg.flt.f3d[k], l + ' dlg.flt.f3d.' + k);
    for (const k of Object.keys(EN.err)) if (/^(flt3d|prj3d)/.test(k)) assert.ok(lang.err[k], l + ' err.' + k);
  }
  t.close();
});

await T.test('Median 3D: the dialog (x, y, z radii, 2.0), the run on a 16-bit stack = ImageJ, ONE undo step, then the macro run() and the Recorder line', async () => {
  const fx = fxOf('filter3d_median_stack_u16');
  const c = fx.cases.find((k) => k.options === 'x=1 y=1 z=1');
  const t = await boot({ channels: 1 });
  await t.open();
  const id = await t.api('filters').addDoc(imageOf(fx.input, 'stk'), { placement: 'tab' });
  await t.runCommand('filtMedian3d', { x: 1, y: 1, z: 1 });
  const spec = lastDialog(t);
  assert.deepEqual(J(spec.fields.map((f) => [f.id, f.value])), [['x', 2], ['y', 2], ['z', 2]]);
  const info = await docOf(t, id);
  assert.deepEqual(await planesOf(t, info), wantPlanes(c.self), 'ImageJ pixels');
  await t.runCommand('editUndo');
  assert.deepEqual(await planesOf(t, info), wantPlanes(fx.input), 'one undo step brings the stack back');
  const rec = t.recorder();
  await rec.open();
  const r = await t.runMacro('run("Median 3D...", "x=1 y=1 z=1");');
  assert.ok(!r || !r.error, JSON.stringify(r));
  assert.deepEqual(await planesOf(t, info), wantPlanes(c.self), 'the macro gives the same pixels');
  await t.runCommand('editUndo');
  await t.runCommand('filtMedian3d', { x: 1, y: 1, z: 1 });
  assert.match(rec.text(), /run\("Median 3D\.\.\.", "x=1 y=1 z=1"\);/, rec.text());
  rec.close();
  t.close();
});

await T.test('Variance 3D of an 8-bit stack becomes 32-bit; Gaussian Blur 3D keeps the type', async () => {
  const fv = fxOf('filter3d_var_stack_u8'), cv = fv.cases[0];
  const t = await boot({ channels: 1 });
  await t.open();
  const id = await t.api('filters').addDoc(imageOf(fv.input, 'stk'), { placement: 'tab' });
  await t.runCommand('filtVar3d', { x: 2, y: 2, z: 2 });
  let info = await docOf(t, id);
  assert.equal(info.bitDepth, 32);
  assert.deepEqual(await planesOf(t, info), wantPlanes(cv.self));
  const fg = fxOf('gauss3d_stack_u16'), cg = fg.cases[0];
  const id2 = await t.api('filters').addDoc(imageOf(fg.input, 'g'), { placement: 'tab' });
  await t.runCommand('filtGauss3d', { x: 2, y: 2, z: 2 });
  info = await docOf(t, id2);
  assert.equal(info.bitDepth, 16);
  assert.deepEqual(await planesOf(t, info), wantPlanes(cg.self));
  t.close();
});

await T.test('a multichannel hyperstack: Median 3D leaves the view on the first plane with the display range of ImageJ', async () => {
  const fx = fxOf('filter3d_median_position_hyper_2c_u16');
  const t = await boot({ channels: 1 });
  await t.open();
  const id = await t.api('filters').addDoc(imageOf(fx.input, 'h'), { placement: 'tab' });
  await t.api('filters').setPosition({ c: 1, z: 2, t: 0 }, { docId: id });
  await t.runCommand('filtMedian3d', { x: 1, y: 1, z: 1 });
  const info = await docOf(t, id);
  assert.deepEqual(J(t.api('filters').position(id)), { c: 0, z: 0, t: 0 });
  const want = fx.cases[0].self;
  for (let c = 0; c < 2; c++) {
    assert.deepEqual(await planesOf(t, info, c), wantPlanes(want, c), 'channel ' + (c + 1));
    assert.deepEqual([info.channels[c].display.min, info.channels[c].display.max], want.displayRanges[c], 'display range of channel ' + (c + 1));
  }
  t.close();
});

await T.test('3D filters refuse a composite image before the dialog, with a sentence of their own', async () => {
  const t = await boot({ channels: 2 });
  await t.open();
  const errs = await t.runCommand('filtGauss3d', undefined, { expectError: true });
  assert.ok(errs.length >= 1);
  t.close();
});

await T.test('3D Project: dialog fields and defaults of ImageJ, the projection = ImageJ, the slice spacing written into the calibration, macro run(), Recorder', async () => {
  const fx = fxOf('project_u8_brightest_Y');
  const c = fx.cases[0];
  const t = await boot({ channels: 1 });
  await t.open();
  await t.api('stk').addDoc(imageOf(fx.input, 'v8'), { placement: 'tab' });
  const ans = { projection: 'brightest', axis: 'y', slice: 1, initial: 0, total: 90, rotation: 30, lower: 1, upper: 255, opacity: 0, surface: 100, interior: 50, interpolate: false };
  await t.runCommand('stackProject3d', ans);
  const spec = lastDialog(t);
  assert.deepEqual(J(spec.fields.map((f) => f.id)), ['projection', 'axis', 'slice', 'initial', 'total', 'rotation', 'lower', 'upper', 'opacity', 'surface', 'interior', 'interpolate']);
  assert.deepEqual(Object.fromEntries(spec.fields.map((f) => [f.id, f.value])),
    { projection: 'brightest', axis: 'y', slice: 1, initial: 0, total: 360, rotation: 10, lower: 1, upper: 255, opacity: 0, surface: 100, interior: 50, interpolate: false });
  const made = (await t.docs()).find((d) => d.name === 'Projections of v8');
  assert.ok(made, 'a new stack Projections of v8');
  assert.deepEqual(await planesOf(t, made), wantPlanes(c.created[0]), 'ImageJ projections');
  // the spacing the dialog shows is written into the image
  const f2 = fxOf('project_u8_spacing'), c2 = f2.cases[0];
  const id2 = await t.api('stk').addDoc(imageOf(f2.input, 'v8s'), { placement: 'tab' });
  await t.runCommand('stackProject3d', Object.assign({}, ans, { slice: 2.5, total: 60 }));
  const docs2 = await t.docs();
  assert.equal(docs2.find((d) => d.docId === id2).calibration.pixelDepth, 2.5, 'cal.pixelDepth = gd.getNextNumber()');
  const made2 = docs2.filter((d) => d.name === 'Projections of v8s').pop();
  assert.deepEqual(await planesOf(t, made2), wantPlanes(c2.created[0]), 'projections with a spacing of 2.5');
  // the macro, answered from the options string, and the Recorder's line
  const rec = t.recorder();
  await rec.open();
  const r = await t.runMacro('run("3D Project...", "projection=[Brightest Point] axis=Y-Axis slice=1 initial=0 total=90 rotation=30 lower=1 upper=255 opacity=0 surface=100 interior=50");');
  assert.ok(!r || !r.error, JSON.stringify(r));
  await t.runCommand('stackProject3d', Object.assign({}, ans, { slice: 2.5 }));
  assert.match(rec.text(), /run\("3D Project\.\.\.", "projection=\[Brightest Point\] axis=Y-Axis slice=2\.5 initial=0 total=90 rotation=30 lower=1 upper=255 opacity=0 surface=100 interior=50"\);/, rec.text());
  rec.close();
  t.close();
});

T.done();
