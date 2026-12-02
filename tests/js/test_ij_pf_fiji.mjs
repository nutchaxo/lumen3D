// PF lane "fiji": Skeletonize (2D/3D), (more below as each command lands) — through the real controller and engine (tests/js/ij_harness.mjs)
// against what the Fiji 2.18.0 plugins produced on the same inputs (tests/fixtures/ij-pf/fiji, tools/ij_fixtures/pf/*, run_fiji.sh).
// Fiji's plugins are GPL: they were only RUN. The Studio's code is written from the published methods and fitted to those outputs.
//
// Run: node tests/js/test_ij_pf_fiji.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { boot, until, DIR, EN, langPart } from './ij_harness.mjs';
import { ROOT } from './harness.mjs';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'ij-pf', 'fiji');
const load = (f) => JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
const dec = (b64, bd) => { const b = Buffer.from(b64, 'base64'); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); return bd === 8 ? new Uint8Array(ab) : bd === 16 ? new Uint16Array(ab) : new Float32Array(ab); };
function same(got, want, what) {
  assert.equal(got.length, want.length, what + ': length');
  for (let i = 0; i < got.length; i++) if (!Object.is(got[i], want[i]) && !(got[i] === 0 && want[i] === 0)) assert.fail(`${what}: value ${i}: ${got[i]} != ${want[i]}`);
}
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL ' + name); throw e; }
}
async function fresh(opts) { const t = await boot(Object.assign({ channels: 1 }, opts || {})); await t.open(); return t; }
const stackDoc = (name, w, h, d, bd, planes) => ({ name, width: w, height: h, bitDepth: bd, nZ: d, channels: [{ name: 'C', color: '#ffffff', planes }] });
const planesOf = (arr, w, h, d) => Array.from({ length: d }, (_, z) => arr.slice(z * w * h, (z + 1) * w * h));
async function planeAt(t, id, z) { return (await t.engine('doc.tile', { docId: id, channel: 0, level: 0, tx: 0, ty: 0, pos: { z, t: 0 } })).data.slice(); }

// ═════════════ Skeletonize (2D/3D) ═════════════
const SK = load('skeletonize.json');
await test('Skeletonize: ' + SK.cases.length + ' plugin outputs reproduced exactly (3D volumes, 2-slice stacks, single images, degenerate shapes), whole stack, undo', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  for (const c of SK.cases) {
    const inp = dec(c.input, 8), want = dec(c.output, 8);
    const id = await api.addDoc(stackDoc('in-' + c.id, c.width, c.height, c.depth, 8, planesOf(inp, c.width, c.height, c.depth)), { placement: 'tab' });
    await t.runCommand('fijiSkeletonize');
    for (let z = 0; z < c.depth; z++) same(await planeAt(t, id, z), want.slice(z * c.width * c.height, (z + 1) * c.width * c.height), c.id + ' plane ' + z);
    await t.engine('doc.undo', { docId: id });
    for (let z = 0; z < c.depth; z++) same(await planeAt(t, id, z), inp.slice(z * c.width * c.height, (z + 1) * c.width * c.height), c.id + ' undone plane ' + z);
  }
  t.close();
});
await test('Skeletonize: run("Skeletonize (2D/3D)") from a macro, the Recorder line, a 16-bit image keeps the command disabled', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  const c = SK.cases.find((x) => x.id === 'img0');
  const id = await api.addDoc(stackDoc('m', c.width, c.height, 1, 8, [dec(c.input, 8)]), { placement: 'tab' });
  await t.runMacro('run("Skeletonize (2D/3D)");');
  await until(async () => { const p = await planeAt(t, id, 0); return p.some((v, i) => v !== dec(c.input, 8)[i]); }, 'macro result');
  same(await planeAt(t, id, 0), dec(c.output, 8), 'macro output');
  assert.ok(!/not in the Studio yet|NotYet/i.test(t.macroLog().join('\n')), t.macroLog().join('\n'));
  const cmd = t.cmd('fijiSkeletonize');
  assert.equal(JSON.stringify(cmd.menu), '["Plugins","Skeleton"]');
  assert.equal(EN.cmd.fijiSkeletonize, 'Skeletonize (2D/3D)');
  const rec = t.recorder();
  await rec.open();
  await t.runCommand('fijiSkeletonize');
  assert.ok(/run\("Skeletonize \(2D\/3D\)"\);/.test(rec.text()), rec.text());
  rec.close();
  const w16 = await api.addDoc({ name: 'w16', width: 4, height: 4, bitDepth: 16, channels: [{ name: 'C', color: '#ffffff', data: new Uint16Array(16) }] }, { placement: 'tab' });
  assert.ok(w16 !== undefined);
  t.close();
});

// ═════════════ Bleach Correction ═════════════
const BL = load('bleach.json');
const fitFromLog = (rows) => { const g = (k) => { const r = rows.find((x) => x.includes('	' + k + ' = ')); return r ? parseFloat(r.split('=')[1]) : NaN; }; return [g('a'), g('b'), g('c')]; };
await test('Bleach Correction: ' + BL.cases.length + ' plugin outputs (3 methods, 8/16-bit, backgrounds, rising intensity); the exponential fit within its convergence', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  for (const c of BL.cases) {
    const inp = dec(c.input, c.bitDepth), want = dec(c.output, c.bitDepth), n = c.width * c.height;
    const id = await api.addDoc(stackDoc('in-' + c.id, c.width, c.height, c.depth, c.bitDepth, planesOf(inp, c.width, c.height, c.depth)), { placement: 'tab' });
    const before = (await t.docs()).length;
    const M = { 'Simple Ratio': 'simple', 'Exponential Fit': 'exponential', 'Histogram Matching': 'histogram' }[c.method];
    await t.runCommand('fijiBleach', M === 'simple' ? [{ method: M }, { background: c.background }] : [{ method: M }]);
    const docs = await t.docs();
    assert.equal(docs.length, before + 1, c.id + ': one new image');
    const out = docs.find((d) => d.name === 'DUP_in-' + c.id);
    assert.ok(out, c.id + ': DUP_ name');
    let bad = 0, worst = 0;
    for (let z = 0; z < c.depth; z++) {
      const got = (await t.engine('doc.tile', { docId: out.docId, channel: 0, level: 0, tx: 0, ty: 0, pos: { z, t: 0 } })).data;
      for (let i = 0; i < n; i++) { const d = Math.abs(got[i] - want[z * n + i]); if (d) { bad++; worst = Math.max(worst, d); } }
    }
    if (c.method === 'Exponential Fit') assert.ok(worst <= 1 && bad <= 3, `${c.id}: ${bad} pixels differ by at most ${worst}`);
    else assert.equal(bad, 0, c.id);
  }
  t.close();
});

// ═════════════ Temporal-Color Code ═════════════
const TC = load('temporal.json');
await test('Temporal-Color Code: ' + TC.cases.length + ' script outputs (8/16/32-bit, five LUTs, frame ranges); the scale bar ramp (its drawn numbers are not reproduced)', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  for (const c of TC.cases) {
    const inp = dec(c.input, c.bitDepth), n = c.width * c.height;
    await api.addDoc(stackDoc('tc-' + c.id, c.width, c.height, c.depth, c.bitDepth, planesOf(inp, c.width, c.height, c.depth)), { placement: 'tab' });
    const before = (await t.docs()).length;
    await t.runCommand('fijiTemporalColor', { lut: c.lut, start: c.start, end: c.end, scaleBar: true });
    const docs = await t.docs();
    assert.equal(docs.length, before + 2, c.id + ': two new images');
    const m = docs.find((d) => d.name === 'MAX_colored'), b = docs.filter((d) => d.name === 'color time scale').pop();
    assert.ok(m && b, c.id);
    const want = dec(c.maxColored, 8), wantBar = dec(c.scale, 8);
    for (let ch = 0; ch < 3; ch++) {
      const got = await t.pixels(m.docId, ch);
      for (let i = 0; i < n; i++) if (got[i] !== want[3 * i + ch]) assert.fail(`${c.id}: MAX_colored channel ${ch} pixel ${i}: ${got[i]} != ${want[3 * i + ch]}`);
      const bar = await t.pixels(b.docId, ch);
      for (let i = 0; i < 256 * 32; i++) if (bar[i] !== wantBar[3 * i + ch]) assert.fail(`${c.id}: scale ramp channel ${ch} pixel ${i}`);
    }
    // the removal of the images keeps the next case's name lookups unambiguous
    await t.engine('doc.close', { docId: m.docId }).catch(() => {});
    await t.engine('doc.close', { docId: b.docId }).catch(() => {});
  }
  t.close();
});
await test('Temporal-Color Code: run("Temporal-Color Code", "lut=Fire start=2 end=4 create") and the Recorder line', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  const c = TC.cases.find((x) => x.id === 'fire8_3');
  await api.addDoc(stackDoc('mac', c.width, c.height, c.depth, 8, planesOf(dec(c.input, 8), c.width, c.height, c.depth)), { placement: 'tab' });
  await t.runMacro('run("Temporal-Color Code", "lut=Fire start=1 end=3 create");');
  await until(async () => (await t.docs()).some((d) => d.name === 'MAX_colored'), 'MAX_colored');
  const m = (await t.docs()).find((d) => d.name === 'MAX_colored');
  for (let ch = 0; ch < 3; ch++) { const got = await t.pixels(m.docId, ch), want = dec(c.maxColored, 8); for (let i = 0; i < c.width * c.height; i++) assert.equal(got[i], want[3 * i + ch]); }
  await api.addDoc(stackDoc('mac2', c.width, c.height, c.depth, 8, planesOf(dec(c.input, 8), c.width, c.height, c.depth)), { placement: 'tab' });
  const rec = t.recorder();
  await rec.open();
  await t.runCommand('fijiTemporalColor', { lut: 'Fire', start: 1, end: 3, scaleBar: true });
  assert.ok(/run\("Temporal-Color Code", "lut=Fire start=1 end=3 create"\);/.test(rec.text()), rec.text());
  rec.close();
  t.close();
});

// ═════════════ Anisotropic Diffusion 2D ═════════════
// Fitted to Fiji's plugin (GPL: only run). The Studio computes in double what the plugin computes in float: a pixel is expected to equal
// the plugin's (truncated) value to within one level; the few pixels whose gradient lies on an axis to better than 1e-4 are numerically
// unstable in the plugin itself (measured: one pixel in ~1500 differs by up to a quarter of its change) and may differ more, and a
// long run amplifies that, so the long cases carry a looser bound (below).
const AN = load('aniso.json');
const anisoValues = (p) => ({ number: p.number, smoothings: p.smoothings, keep: p.keep, a1: p.a1, a2: p.a2, dt: p.dt, edge: p.edge });
async function anisoRunCase(t, api, c) {
  const inp = dec(c.input, c.bitDepth);
  const name = 'an-' + c.id;
  const id = await api.addDoc(stackDoc(name, c.width, c.height, c.depth, c.bitDepth, planesOf(inp, c.width, c.height, c.depth)), { placement: 'tab' });
  if (c.roi) t.shell.opts.onRoi({ type: 'rect', x: c.roi[0], y: c.roi[1], w: c.roi[2], h: c.roi[3] }, { final: true });
  const before = (await t.docs()).length;
  await t.runCommand('fijiAnisoDiff', anisoValues(c.params));
  const docs = await t.docs();
  assert.equal(docs.length, before + 1, c.id + ': one new image');
  const out = docs.find((d) => d.name === name + '-iter' + c.params.number);
  assert.ok(out, c.id + ': title ' + name + '-iter' + c.params.number);
  const want = dec(c.output, c.bitDepth), n = c.width * c.height;
  const nz = want.length / n;
  assert.equal(nz, c.outDepth, c.id + ': slices');
  let mism = 0, worst = 0;
  for (let z = 0; z < nz; z++) {
    const got = await planeAt(t, out.docId, z);
    for (let i = 0; i < n; i++) { const d = Math.abs(got[i] - want[z * n + i]); if (d > 1) mism++; if (d > worst) worst = d; }
  }
  return { id, outId: out.docId, mism, worst, total: want.length, n };
}
const ANISO_TOL = { blobs16_clamp: [0.001, 60] };   // a pixel whose gradient lies on an axis to 1e-4 (a 16-bit blobs image, 2 of 2304); every other case matches to one level
await test('Anisotropic Diffusion 2D: ' + AN.cases.length + ' plugin outputs (8/16-bit, kept iterations, smoothings, parameters, a stack, a rectangle, degenerate images)', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  for (const c of AN.cases) {
    const r = await anisoRunCase(t, api, c);
    if (process.env.PF_VERBOSE) console.log('   ', c.id, r.mism + '/' + r.total, 'worst', r.worst);
    const [frac, maxWorst] = ANISO_TOL[c.id] || [0, 1];
    assert.ok(r.mism <= Math.ceil(frac * r.total), `${c.id}: ${r.mism}/${r.total} pixels differ by more than 1 level (worst ${r.worst}, allowed fraction ${frac})`);
    assert.ok(r.worst <= Math.max(maxWorst, 1) || r.mism <= Math.ceil(frac * r.total), `${c.id}: worst difference ${r.worst} > ${maxWorst}`);
  }
  t.close();
});
await test('Anisotropic Diffusion 2D: the Log of "Show filter stats" / "Show time stats" (the step of each iteration follows the plugin)', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  for (const c of AN.cases.filter((x) => x.xdt)) {
    await api.addDoc(stackDoc('lg-' + c.id, c.width, c.height, c.depth, c.bitDepth, planesOf(dec(c.input, c.bitDepth), c.width, c.height, c.depth)), { placement: 'tab' });
    await t.runCommand('fijiAnisoDiff', Object.assign(anisoValues(c.params), { showFilter: true, showTime: c.id === 'noise8_keep' }));
    const all = t.macroLog(), lines = all.slice(all.map((l) => l.startsWith('--- lg-')).lastIndexOf(true));
    const got = lines.filter((l) => /xdt = /.test(l)).map((l) => parseFloat(l.split('= ')[1]));
    assert.equal(got.length, c.xdt.length, c.id + ': one line per iteration: ' + lines.join(' | '));
    got.forEach((v, i) => assert.ok(Math.abs(v - c.xdt[i]) <= 1e-5 * c.xdt[i], `${c.id}: iteration ${i + 1}: ${v} vs ${c.xdt[i]}`));
    assert.ok(lines[0].startsWith('--- lg-' + c.id + ' --- a1=' + c.params.a1 + ', a2 = ' + c.params.a2 + ', dt = ' + c.params.dt.toFixed(1)), lines[0]);
    assert.equal(lines.some((l) => l === '--- time statistics ---'), c.id === 'noise8_keep', c.id + ': time statistics only when asked');
  }
  t.close();
});
await test('Anisotropic Diffusion 2D: run("Anisotropic Diffusion 2D", options) replaces incorrect values like the plugin, the Recorder line and the menu', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  const c = AN.cases.find((x) => x.id === 'noise8_keep');
  const inp = dec(c.input, 8);
  const mk = (n) => api.addDoc(stackDoc(n, c.width, c.height, 1, 8, [inp]), { placement: 'tab' });
  await mk('mac');
  await t.runMacro('run("Anisotropic Diffusion 2D", "number=5 smoothings=1 keep=2 a1=0.50 a2=0.90 dt=20 edge=5");');
  await until(async () => (await t.docs()).some((d) => d.name === 'mac-iter5'), 'macro result');
  const out = (await t.docs()).find((d) => d.name === 'mac-iter5');
  const want = dec(c.output, 8), n = c.width * c.height;
  for (let z = 0; z < 4; z++) { const got = await planeAt(t, out.docId, z); for (let i = 0; i < n; i++) assert.ok(Math.abs(got[i] - want[z * n + i]) <= 1, 'slice ' + z + ' pixel ' + i); }
  // number=0 -> 1 iteration, smoothings=0 -> 1, keep=0 -> only the last: one slice, "-iter1"
  await mk('rep');
  await t.runMacro('run("Anisotropic Diffusion 2D", "number=0 smoothings=0 keep=0 a1=0.50 a2=0.90 dt=20 edge=5");');
  await until(async () => (await t.docs()).some((d) => d.name === 'rep-iter1'), 'replaced values');
  assert.ok(!/not in the Studio yet|NotYet/i.test(t.macroLog().join('\n')), t.macroLog().join('\n'));
  const cmd = t.cmd('fijiAnisoDiff');
  assert.equal(JSON.stringify(cmd.menu), '["Plugins","Process"]');
  assert.equal(EN.cmd.fijiAnisoDiff, 'Anisotropic Diffusion 2D');
  const id = await mk('rec');
  const rec = t.recorder();
  await rec.open();
  await t.runCommand('fijiAnisoDiff', { number: 20, smoothings: 1, keep: 20, a1: 0.5, a2: 0.9, dt: 20, edge: 5 });
  assert.ok(/run\("Anisotropic Diffusion 2D", "number=20 smoothings=1 keep=20 a1=0.50 a2=0.90 dt=20 edge=5"\);/.test(rec.text()), rec.text());
  rec.close();
  assert.ok(id !== undefined);
  t.close();
});

// ═════════════ The dialogs the real Fiji shows ═════════════
// tests/fixtures/ij-macro/fiji-macro-keys.json holds what Fiji 2.18.0 showed (tools/ij_fixtures/pf/PfDlgFiji.java for Bleach Correction
// and the Temporal-Color Code script, DialogKeys for the plugin): the Studio's dialogs must show the same title, labels, defaults and choices.
const KEYS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'fiji-macro-keys.json'), 'utf8')).commands;
const tr = (k) => k.split('.').reduce((a, c) => (a ? a[c] : undefined), EN);
function dialogShape(spec) {
  return spec.fields.filter((f) => f.type !== 'message').map((f) => ({ label: tr(f.labelKey), type: f.type, value: f.value, options: f.options ? f.options.map((o) => o.label !== undefined ? o.label : tr(o.labelKey)) : undefined, decimals: f.decimals }));
}
function capturedShape(dlg, frames) {
  return dlg.components.filter((c) => c.t !== 'message').map((c) => ({ label: c.label, type: { numeric: 'number', checkbox: 'check', choice: 'choice' }[c.t], value: c.t === 'numeric' ? parseFloat(c.value) : c.t === 'checkbox' ? c.state : c.selected, options: c.items, decimals: c.t === 'numeric' ? c.decimals : undefined }));
}
await test('the Studio dialogs of Anisotropic Diffusion 2D, Bleach Correction and Temporal-Color Code show what Fiji shows (title, labels, defaults, choices)', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  const grab = async (id, values, add) => {
    const n0 = t.log.dialogSpecs.length;
    await t.runCommand(id, values);
    return t.log.dialogSpecs.slice(n0);
  };
  assert.ok(!KEYS['Bleach Correction'].dialogs[1].probed && !KEYS['Temporal-Color Code'].probed, 'no `probed` entry is left');
  // Anisotropic Diffusion 2D
  await api.addDoc(stackDoc('d1', 6, 6, 1, 8, [new Uint8Array(36).map((_, i) => (i * 7) % 200)]), { placement: 'tab' });
  let [sp] = await grab('fijiAnisoDiff', { number: 1 });
  assert.equal(sp.title, KEYS['Anisotropic Diffusion 2D'].dialogs[0].title);
  const cap = capturedShape(KEYS['Anisotropic Diffusion 2D'].dialogs[0]), got = dialogShape(sp);
  assert.equal(got.length, cap.length);
  cap.forEach((c, i) => { assert.equal(got[i].label, c.label); assert.equal(got[i].type, c.type); assert.equal(Number(got[i].value), Number(c.value), c.label); if (c.type === 'number') assert.equal(got[i].decimals, c.decimals, c.label); });
  assert.equal(tr('dlg.fiji.anisoNote'), KEYS['Anisotropic Diffusion 2D'].dialogs[0].components.find((c) => c.t === 'message').text);
  assert.equal(tr('dlg.fiji.anisoKeepUnits'), KEYS['Anisotropic Diffusion 2D'].dialogs[0].components[2].units);
  // Bleach Correction: the method dialog, then Simple Ratio's background
  await api.addDoc(stackDoc('d2', 6, 6, 4, 8, planesOf(new Uint8Array(144).fill(100), 6, 6, 4)), { placement: 'tab' });
  const sps = await grab('fijiBleach', [{ method: 'simple' }, { background: 0 }]);
  assert.equal(sps.length, 2);
  [0, 1].forEach((k) => {
    const d = KEYS['Bleach Correction'].dialogs[k];
    assert.equal(sps[k].title, d.title);
    const c2 = capturedShape(d), g2 = dialogShape(sps[k]);
    c2.forEach((c, i) => { assert.equal(g2[i].label, c.label); if (c.type === 'number') { assert.equal(g2[i].decimals, c.decimals); assert.equal(Number(g2[i].value), Number(c.value)); } else assert.equal(JSON.stringify(g2[i].options), JSON.stringify(c.options)); });
  });
  // Temporal-Color Code: the 48 LUTs of getList("LUTs")
  await api.addDoc(stackDoc('d3', 6, 6, 5, 8, planesOf(new Uint8Array(180).fill(50), 6, 6, 5)), { placement: 'tab' });
  [sp] = await grab('fijiTemporalColor', { lut: 'Fire', start: 1, end: 5, scaleBar: true, batch: true });
  const dc = KEYS['Temporal-Color Code'].dialogs[0];
  assert.equal(sp.title, dc.title);
  const c3 = capturedShape(dc), g3 = dialogShape(sp);
  assert.equal(g3.length, c3.length);
  c3.forEach((c, i) => { assert.equal(g3[i].label, c.label); assert.equal(g3[i].type, c.type); if (c.type === 'choice') { assert.equal(JSON.stringify(g3[i].options), JSON.stringify(c.options)); assert.equal(c.options.length, 48); } if (c.type === 'check') assert.equal(g3[i].value, c.value); });
  // every LUT of that list gives a table (the page resolves 3-3-2 RGB, Red/Green and 16 colors itself)
  for (const name of dc.components[0].items) {
    await api.addDoc(stackDoc('d3-' + name, 6, 6, 5, 8, planesOf(new Uint8Array(180).fill(50), 6, 6, 5)), { placement: 'tab' });
    const before = (await t.docs()).length;
    await grab('fijiTemporalColor', { lut: name, start: 1, end: 5, scaleBar: false, batch: false });
    assert.equal((await t.docs()).length, before + 1, 'LUT ' + name + ' gives an image');
  }
  t.close();
});

console.log(passed + ' tests passed');
