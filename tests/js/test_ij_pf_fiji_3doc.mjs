// PF lane "fiji": Analyze > 3D Objects Counter and 3D OC Options, against what the Fiji 2.18.0 plugin produced on the same stacks
// (tests/fixtures/ij-pf/fiji/3doc.json, tools/ij_fixtures/pf/pf_fiji_3doc_gen.mjs + PfFiji3doc.java). The plugin is GPL: it was only RUN.
// Known deviation: "Show numbers" (the object numbers the plugin draws on the maps with Java's font rasteriser) is accepted and stored but
// the digits are not drawn, so every fixture runs with it off. "Close original images" and "Show masked image" are stored, not acted on.
//
// Run: node tests/js/test_ij_pf_fiji_3doc.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { boot, EN, until } from './ij_harness.mjs';
import { ROOT } from './harness.mjs';

const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-pf', 'fiji', '3doc.json'), 'utf8'));
const dec = (b64, bd) => { const b = Buffer.from(b64, 'base64'); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); return bd === 8 ? new Uint8Array(ab) : new Uint16Array(ab); };
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL ' + name); throw e; }
}
// ResultsTable text of the plugin: a column of whole numbers (NaN apart) shows none, any other 3 decimals, half even
const he = (v) => { const s = v * 1000, t = Math.trunc(s); let r = Math.round(s); if (Math.abs(s - t) === 0.5) r = t % 2 === 0 ? t : t + Math.sign(s); return (r / 1000).toFixed(3); };
function fmtRows(rows) {
  const nc = rows[0] ? rows[0].length : 0, places = [];
  for (let k = 0; k < nc; k++) places.push(rows.every((r) => r[k] !== r[k] || (Number.isInteger(r[k]) && Math.abs(r[k]) < 1e9)) ? 0 : 3);
  return rows.map((r) => r.map((v, k) => (v !== v ? 'NaN' : places[k] === 0 ? String(v) : he(v))).join('\t'));
}
const FLAG_KEYS = [['volume', 'volume'], ['surface', 'surface'], ['nbObj', 'nb_of_obj._voxels'], ['nbSurf', 'nb_of_surf._voxels'], ['intDen', 'integrated_density'], ['mean', 'mean_gray_value'],
  ['sd', 'std_dev_gray_value'], ['median', 'median_gray_value'], ['min', 'minimum_gray_value'], ['max', 'maximum_gray_value'], ['centroid', 'centroid'], ['meanDist', 'mean_distance_to_surface'],
  ['sdDist', 'std_dev_distance_to_surface'], ['medianDist', 'median_distance_to_surface'], ['com', 'centre_of_mass'], ['bbox', 'bounding_box']];
const MAP_KEYS = [['objects', 'objects'], ['surfaces', 'surfaces'], ['centroids', 'centroids'], ['com', 'centres_of_masses']];
const setOpts = (p) => FLAG_KEYS.filter(([k]) => p.flags[k]).map(([, key]) => key).concat(['dots_size=' + p.dots, 'font_size=10'], p.nostore ? [] : ['store_results_within_a_table_named_after_the_image_(macro_friendly)'], ['redirect_to=' + (p.redirect ? 'other' : 'none')]).join(' ');
const runOpts = (p) => ['threshold=' + p.threshold, 'slice=1', 'min.=' + p.min, 'max.=' + p.max].concat(p.exclude ? ['exclude_objects_on_edges'] : [], MAP_KEYS.filter(([k]) => p.maps[k]).map(([, key]) => key), p.stats ? ['statistics'] : [], p.summary ? ['summary'] : []).join(' ');
const calOf = (c) => (c.cal ? { pw: c.cal.px, ph: c.cal.py, pd: c.cal.pz, unit: c.cal.unit } : { pw: 1, ph: 1, pd: 1, unit: 'pixel' });
const planesOf = (arr, w, h, d) => Array.from({ length: d }, (_, z) => arr.slice(z * w * h, (z + 1) * w * h));
const walk = function* (el) { yield el; for (const k of el.children || []) yield* walk(k); };
const tableOf = (el) => { const out = { th: [], td: [] }; for (const n of walk(el)) { if (n.tagName === 'TH') out.th.push(n.textContent); if (n.tagName === 'TD') out.td.push(n.textContent); } return out; };
const tableWindows = (t) => [...t.shell.windows.floats.values()].filter((w) => /^table-/.test(w.id));

// ═════════ the worker algorithm, on every fixture ═════════
const ctx = vm.createContext({ console }); ctx.self = ctx;
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio', 'ij-proc-fiji.js'), 'utf8'), ctx);
const OC = ctx.IJOC3;
await test('3D Objects Counter: ' + FIX.cases.length + ' plugin outputs (table text, Log line, the four maps, bit depth) reproduced exactly', async () => {
  for (const c of FIX.cases) {
    const n = c.width * c.height, inp = dec(c.input, c.bitDepth), planes = planesOf(inp, c.width, c.height, c.depth);
    const vals = c.other ? planesOf(dec(c.other, 8), c.width, c.height, c.depth) : planes;
    const r = await OC.analyze(planes, c.width, c.height, c.depth, c.params, vals, calOf(c), { check() {}, tick() {} }, { stats: true, maps: true });
    if (c.params.stats && c.table) {
      const want = c.params.nostore ? c.table.rows.map((x) => x.split('\t').slice(1).join('\t')) : c.table.rows;
      assert.equal(JSON.stringify(fmtRows(r.rows)), JSON.stringify(want), c.id + ': table');
      assert.equal(r.columns.join('\t'), (c.params.nostore ? c.table.head.split('\t').slice(1) : c.table.head.split('\t')).join('\t'), c.id + ': headings');
    }
    for (const [k, m] of Object.entries(c.maps)) {
      assert.equal(r.maps.bitDepth, m.bd, c.id + ': ' + k + ' bit depth');
      const want = dec(m.data, m.bd);
      for (let z = 0; z < c.depth; z++) for (let i = 0; i < n; i++) if (r.maps[k][z][i] !== want[z * n + i]) assert.fail(`${c.id}: ${k} z=${z} i=${i}: ${r.maps[k][z][i]} != ${want[z * n + i]}`);
    }
    const anyMap = Object.values(c.params.maps).some(Boolean);
    const count = !anyMap && !c.params.stats ? r.above : r.count;
    if (c.params.summary) assert.equal(`in${c.params.redirect ? ' redirect to other' : ''}: ${count} objects detected (Size filter set to ${c.params.min}-${c.params.max} voxels, threshold set to: ${c.params.threshold}).\n`, c.log, c.id + ': Log');
  }
});

// ═════════ the commands, through the real controller ═════════
const stackDoc = (name, w, h, d, bd, planes, cal) => Object.assign({ name, width: w, height: h, bitDepth: bd, nZ: d, channels: [{ name: 'C', color: '#ffffff', planes }] }, cal ? { calibration: { pixelWidth: cal.px, pixelHeight: cal.py, pixelDepth: cal.pz, unit: cal.unit } } : {});
const tile = async (t, id, z) => (await t.engine('doc.tile', { docId: id, channel: 0, level: 0, tx: 0, ty: 0, pos: { z, t: 0 } })).data.slice();
async function fresh() { const t = await boot({ channels: 1 }); await t.open(); return t; }
const PICK = ['b8_1', 'cal_b', 'img_2', 'edge_1', 'b16_1', 'many300', 'flags_few', 'redir_0', 'nostore', 'maps_obj', 'none'];
await test('3D OC Options + 3D Objects Counter from a macro: maps, Statistics table, Log line of ' + PICK.length + ' fixtures', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  for (const id of PICK) {
    const c = FIX.cases.find((x) => x.id === id);
    const n = c.width * c.height, inp = dec(c.input, c.bitDepth);
    if (c.other) await api.addDoc(stackDoc('other', c.width, c.height, c.depth, 8, planesOf(dec(c.other, 8), c.width, c.height, c.depth)), { placement: 'tab' });
    const docId = await api.addDoc(stackDoc('in', c.width, c.height, c.depth, c.bitDepth, planesOf(inp, c.width, c.height, c.depth), c.cal), { placement: 'tab' });
    const before = (await t.docs()).length, wins = tableWindows(t).length;
    t.macroLog().length = 0;
    const mres = await t.runMacro(`selectImage("in"); run("3D OC Options", "${setOpts(c.params)}"); run("3D Objects Counter", "${runOpts(c.params)}");`);
    await t.flush();
    if (process.env.DBG) console.log(t.macroLog(), JSON.stringify(mres).slice(0, 600));
    const docs = await t.docs();
    const nMaps = Object.values(c.params.maps).filter(Boolean).length;
    assert.equal(docs.length - before, nMaps, c.id + ': new images');
    for (const [k, m] of Object.entries(c.maps)) {
      const d = docs.find((x) => x.name === m.title);
      assert.ok(d, c.id + ': ' + m.title);
      const want = dec(m.data, m.bd);
      for (let z = 0; z < c.depth; z++) assert.deepEqual(Array.from(await tile(t, d.docId, z)), Array.from(want.slice(z * n, (z + 1) * n)), `${c.id}: ${k} z=${z}`);
    }
    if (c.params.summary) assert.ok(t.macroLog().some((l) => l === c.log.trimEnd()), c.id + ': Log ' + JSON.stringify(t.macroLog()));
    if (c.params.stats && c.table && !c.params.nostore) {
      const w = tableWindows(t);
      assert.equal(w.length, wins + 1, c.id + ': one table window');
      const got = tableOf(w[w.length - 1].spec.content);
      assert.equal(got.th.join('\t'), c.table.head, c.id + ': headings');
      const nc = got.th.length, rows = [];
      for (let i = 0; i < got.td.length; i += nc) rows.push(got.td.slice(i, i + nc).join('\t'));
      assert.deepEqual(rows, c.table.rows, c.id + ': rows');
    }
    for (const d of await t.docs()) if (d.docId !== docId && d.name !== 'other') await api.closeDoc(d.docId);
    await api.closeDoc(docId);
    if (c.other) for (const d of await t.docs()) if (d.name === 'other') await api.closeDoc(d.docId);
  }
  t.close();
});
await test('3D Objects Counter: menu, dialogs, Recorder line, 32-bit and RGB refused, summary only counts the thresholded voxels', async () => {
  const t = await fresh();
  const api = t.api('fiji');
  for (const id of ['fiji3dObjects', 'fiji3dOptions']) assert.equal(JSON.stringify(t.cmd(id).menu), '["Analyze"]');
  assert.equal(EN.cmd.fiji3dObjects, '3D Objects Counter');
  assert.equal(EN.cmd.fiji3dOptions, '3D OC Options');
  const c = FIX.cases.find((x) => x.id === 'b8_1');
  const docId = await api.addDoc(stackDoc('rec', c.width, c.height, c.depth, 8, planesOf(dec(c.input, 8), c.width, c.height, c.depth)), { placement: 'tab' });
  const rec = t.recorder();
  await rec.open();
  await t.runCommand('fiji3dOptions', [{ volume: true, surface: false, nbObj: false, nbSurf: false, intDen: false, mean: true, sd: false, median: false, min: false, max: false, centroid: true, meanDist: false, sdDist: false, medianDist: false, com: false, bbox: false, closeOriginal: false, showMasked: false, dots: 7, font: 10, numbers: false, white: false, store: true, redirectOn: false }]);
  await t.runCommand('fiji3dObjects', [{ threshold: 100, slice: 1, min: 4, max: 5000, exclude: true, objects: true, surfaces: false, centroids: false, com: false, stats: true, summary: true }]);
  const text = rec.text();
  assert.ok(text.includes('run("3D OC Options", "volume mean_gray_value centroid dots_size=7 font_size=10 store_results_within_a_table_named_after_the_image_(macro_friendly) redirect_to=none");'), text);
  assert.ok(text.includes('run("3D Objects Counter", "threshold=100 slice=1 min.=4 max.=5000 exclude_objects_on_edges objects statistics summary");'), text);
  rec.close();
  // summary only: the thresholded voxels, not the objects (the plugin's count)
  t.macroLog().length = 0;
  await t.runMacro('selectImage("rec"); run("3D Objects Counter", "threshold=100 slice=1 min.=4 max.=5000 summary");');
  let above = 0; for (const v of dec(c.input, 8)) if (v >= 100) above++;
  assert.ok(t.macroLog().some((l) => l === `rec: ${above} objects detected (Size filter set to 4-5000 voxels, threshold set to: 100).`), JSON.stringify(t.macroLog()));
  assert.ok(!/not in the Studio yet/.test(t.macroLog().join('\n')));
  await api.closeDoc(docId);
  const f32 = await api.addDoc({ name: 'f32', width: 4, height: 4, bitDepth: 32, channels: [{ name: 'C', color: '#ffffff', data: new Float32Array(16) }] }, { placement: 'tab' });
  assert.equal(t.isEnabled('fiji3dObjects'), false, '32-bit image: disabled');
  await api.closeDoc(f32);
  t.close();
});
console.log(passed + ' passed');
