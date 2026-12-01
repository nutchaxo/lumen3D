// The Bio-Formats Importer answered by ij-macro-io.js for TIFF / OME-TIFF / LSM (FINISH.md §3.3 bioFormats) against Fiji 2.18's own
// importer: every case of tests/fixtures/ij-macro/bioformats-golden.json (tools/ij_fixtures/macro/BioFormatsGolden.java, BF.openImagePlus
// with the options the macro keys set) on the files of tests/fixtures/ij-macro/formats/_bio/: number of images, title, dimensions,
// bit depth, calibration, hyperstack, composite mode, every plane's label and corner pixels, each channel's LUT (its brightest entry)
// and display range. Run through the worker runtime with the scripted page of ij_macro_rt_support.mjs (run("Bio-Formats Importer", …)
// answers status 'file' op bioFormats, as the page's run() table does). Other formats stay refused with err.macBioFormats.
//
// Run: node tests/js/test_ij_macro_bioformats.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';
import { xrt, withExtras } from './ij_macro_worker_extras_support.mjs';
import { TEXTS } from './ij_macro_rt_support.mjs';

const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'bioformats-golden.json'), 'utf8'));
const BIO = path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'formats');
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); } catch (err) { console.error('FAIL ' + name); throw err; }
}
const t = withExtras(await xrt({ rt: { packages: ['multi', 'geom', 'roi', 'ana', 'io', 'stk'], pre: ['ij-macro-io.js'] } }));
t.page.answers.run = async (a) => {
  if (a.name === 'Bio-Formats Importer') return { status: 'file', file: { op: 'bioFormats', values: {}, options: a.options, name: a.name, pathText: null }, current: a.current, created: [], closed: [] };
  return { status: 'unrecognized', text: 'Unrecognized command: "' + a.name + '"', current: a.current, created: [], closed: [] };
};
const tree = {};
for (const sub of ['ome-tiff/in/x.ome.tif', 'lsm/in/x.lsm', 'tif/in/s.tif']) tree[path.basename(sub)] = new Uint8Array(fs.readFileSync(path.join(BIO, '_bio', sub)));
tree['x.czi'] = new Uint8Array(8);
t.grant('Data', t.disk(tree), { mode: 'allow' });

// the description of BioFormatsGolden.describe, written in the macro language (the LUT: its entry 255; the range: the display range)
const DESCRIBE = [
  'function d4(v) { return d2s(v, 4); }',
  'function describe() {',
  '  getDimensions(w, h, c, z, t); getVoxelSize(pw, ph, pd, u);',
  '  comp = is("composite"); s = getTitle() + " " + w + "x" + h + " c" + c + " z" + z + " t" + t + " bd" + bitDepth() + " cal " + d4(pw) + "," + d4(ph) + "," + d4(pd) + " " + u;',
  '  s = s + " hyper " + Stack.isHyperstack + " composite " + comp;',
  '  if (comp) { Stack.getDisplayMode(m); if (m == "color") m = "color"; s = s + " mode " + m; }',
  '  print(s);',
  '  n = nSlices;',
  '  for (i = 1; i <= n; i++) { setSlice(i); print(i + " [" + getMetadata("Label") + "] " + getPixel(0, 0) + " " + getPixel(1, 0) + " " + getPixel(w - 1, h - 1)); }',
  '  for (k = 1; k <= c; k++) { if (c > 1) Stack.setChannel(k); getLut(r, g, b); getMinAndMax(mn, mx); print("channel " + k + " lut " + r[255] + "," + g[255] + "," + b[255] + " range " + d4(mn) + "-" + d4(mx)); }',
  '}'
].join('\n');

for (const [name, c] of Object.entries(G.cases)) {
  await test('Bio-Formats Importer ' + name + ': ' + c.file + ' color_mode=' + c.color_mode + ' view=' + c.view + ' stack_order=' + c.stack_order + (c.split_channels ? ' split_channels' : ''), async () => {
    await t.run('close("*");');
    const file = path.basename(c.file);
    const opts = 'open=/Data/' + file + ' color_mode=' + c.color_mode + ' view=[' + c.view + '] stack_order=' + c.stack_order + (c.split_channels ? ' split_channels' : '');
    const r = await t.runF(DESCRIBE + '\nrun("Bio-Formats Importer", "' + opts + '");\nprint("images " + nImages);\nlist = getList("image.titles");\nfor (k = 0; k < list.length; k++) { selectImage(list[k]); describe(); }', { texts: TEXTS });
    assert.equal(r.result.error, null, JSON.stringify(r.result.error));
    // the macro prints what getVoxelSize / Stack.isHyperstack / is() answer ("microns", 1 / 0); Fiji's describe wrote Java's values
    const want = c.log.map((l) => l.replace(/ micron hyper /, ' microns hyper ').replace(/ pixel hyper /, ' pixels hyper ').replace(/ hyper (true|false) composite (true|false)/, (m, h, k) => ' hyper ' + (h === 'true' ? 1 : 0) + ' composite ' + (k === 'true' ? 1 : 0)));
    // Fiji names the micrometre "micron"; the LSM fixture: see the note of run_bioformats.sh (Fiji reads its Z as frames, no voxel size)
    // a multi-channel Studio document is always a CompositeImage: a "Standard ImageJ" view of several channels says composite (the
    // planes, labels, dimensions and ranges are Fiji's)
    let got = name === 'ome-standard' ? r.log.map((l) => l.replace(' composite 1 mode composite', ' composite 0')) : r.log;
    // the synthetic LSM (make_format_inputs.mjs) has no scan-information block: Fiji's reader then takes its two planes as time points
    // and drops the voxel size, while its CZ_LSMINFO says DimensionZ = 2 and 0.5 µm voxels (what the Studio reads, the published
    // layout); planes, channels, LUTs and ranges are Fiji's
    if (name === 'lsm-default') got = got.map((l) => l.replace(' c2 z2 t1 ', ' c2 z1 t2 ').replace('cal 0.5000,0.5000,2.0000 microns', 'cal 1.0000,1.0000,1.0000 pixels').replace(/z:(\d)\/2 - x\.lsm/, 't:$1/2 - x.lsm'));
    assert.deepEqual(got, want, name);
  });
}

await test('Bio-Formats Importer on another format: refused with err.macBioFormats', async () => {
  const r = await t.runF('run("Bio-Formats Importer", "open=/Data/x.czi");', { texts: Object.assign({}, TEXTS, { 'err.macBioFormats': 'BIO' }) });
  assert.equal(r.result.error && r.result.error.message, 'BIO');
});

t.close();
console.log('test_ij_macro_bioformats: ' + passed + ' passed');
