// Process › Batch in the worker runtime over many files, and the batch commands of ij-macro-io.js:
//   • Process › Batch › Macro… over 1000 TIFF files (BatchProcessor closes each image): every file processed and saved, no document,
//     batch image or working copy left, and the memory of the Node process (heap + ArrayBuffers, after a forced collection) bounded
//     against the 1000 images it read — the Studio's batch does not keep what it processed (FINISH.md, batch-leak-unmeasured);
//   • Process › Batch › Convert… (BatchConverter): every image of the input folder written in the chosen format to the output folder,
//     the names (IJ.saveAs: extension updated), the scale, "8-bit TIFF", AVI files and dot files skipped, a file ImageJ cannot open
//     logged ("IJ.openImage() returned null: …"), the boxes of a missing folder;
//   • Process › Batch › Measure… (BatchMeasure): "Display label" switched on, Measure run on each image, each image closed.
// The page is the scripted page of ij_macro_rt_support.mjs (the real commands are tested in their own suites).
//
// Run: node tests/js/test_ij_macro_batch_scale.mjs
import assert from 'node:assert/strict';
import vm from 'node:vm';
import v8 from 'node:v8';
import { xrt, withExtras } from './ij_macro_worker_extras_support.mjs';
import { TEXTS } from './ij_macro_rt_support.mjs';

v8.setFlagsFromString('--expose_gc');
const gc = vm.runInNewContext('gc');
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); } catch (err) { console.error('FAIL ' + name); throw err; }
}
const BTEXTS = Object.assign({}, TEXTS, {
  'dlg.mac.batch.errTitle': 'Batch Processor', 'dlg.mac.batch.noInput': 'Please choose an input folder',
  'dlg.mac.batch.badInput': 'Input does not exist or is not a folder\n \n{path}', 'dlg.mac.batch.badOutput': 'Output does not exist or is not a folder\n \n{path}',
  'dlg.mac.batch.noCode': 'There is no macro code in the text area'
});

async function boot() {
  const t = withExtras(await xrt({ rt: { packages: ['multi', 'geom', 'roi', 'ana', 'io', 'edit', 'stk', 'filters'], pre: ['ij-macro-io.js'] } }));
  const page = t.page;
  page.prefs = { input: '', output: '', format: 'TIFF', macro: '' };
  page.measured = [];
  page.answers['batch.prefs'] = () => Object.assign({}, page.prefs);
  page.answers.run = async (a) => {
    const id = a.current;
    const done = (cur) => ({ status: 'ok', current: cur === undefined ? id : cur, created: [], closed: [] });
    switch (a.name) {
      case 'Invert': await t.ok('doc.run', { docId: id, op: 'invert', params: {}, roi: null, channel: null }); return done();
      case 'Measure': { const im = page.images.find((x) => x.docId === id); page.measured.push(im ? im.title : null); return done(); }
      case 'Convert...': return { status: 'file', file: { op: 'batchConvert', values: {}, options: a.options, name: a.name }, current: id, created: [], closed: [] };
      case 'Measure...': return { status: 'file', file: { op: 'batchMeasure', values: {}, options: a.options, name: a.name, pathText: null }, current: id, created: [], closed: [] };
      default: return { status: 'unrecognized', text: 'Unrecognized command: "' + a.name + '"', current: id, created: [], closed: [] };
    }
  };
  return t;
}
/* An ImageJ TIFF of w × h written by the core TIFF writer (8-bit unless o.bd). */
function tiffOf(W, w, h, seed, o = {}) {
  const bd = o.bd || 8;
  const n = w * h;
  const data = bd === 8 ? new Uint8Array(n) : bd === 16 ? new Uint16Array(n) : new Float32Array(n);
  for (let i = 0; i < n; i++) data[i] = (i * 7 + seed * 13) % (bd === 8 ? 256 : 4096);
  return W.IJTiff.write({ name: 'x', width: w, height: h, bitDepth: bd, nZ: 1, nT: 1, active: 0, visible: [true], calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'pixel' },
    channels: [{ name: 'C1', color: '#ffffff', display: { min: 0, max: bd === 8 ? 255 : 4095, lut: 'Grays', invert: false }, data, planes: [data] }] });
}
const mem = () => { gc(); gc(); const m = process.memoryUsage(); return m.heapUsed + m.arrayBuffers; };

await test('Process › Batch › Macro… over 1000 files: all processed and saved, nothing left behind, memory bounded', async () => {
  const t = await boot();
  const N = 1000;
  const tree = {};
  for (let i = 0; i < N; i++) tree['img' + String(i).padStart(4, '0') + '.tif'] = tiffOf(t.W, 64, 64, i);
  const inDisk = t.disk(tree), outDisk = t.disk({});
  t.grants.length = 0;
  t.grant('Data', inDisk, { mode: 'allow' });
  t.grant('Out', outDisk, { mode: 'allow' });
  // a first run warms every code path (the language, the codecs, the engine's caches) before the measure
  const warm = await t.runFX('run("Invert");', { batch: { input: '/Data/', output: '/Out/', format: 'TIFF', filter: 'img000', test: false } }, { texts: BTEXTS });
  assert.equal(warm.result.error, null, 'warm-up run');
  const before = mem();
  const docsBefore = t.page.images.length;
  const r = await t.runFX('run("Invert");', { batch: { input: '/Data/', output: '/Out/', format: 'TIFF', filter: '', test: false } }, { texts: BTEXTS });
  assert.equal(r.result.error, null, 'the batch ran ' + JSON.stringify(r.result.error));
  assert.equal(r.result.batch.processed.length, N, 'every file processed');
  const after = mem();
  const out = outDisk.tree().files.filter((k) => k.endsWith('.tif'));
  assert.equal(out.length, N, 'every image saved');
  assert.equal(t.page.images.length, docsBefore, 'no image left open');
  const grown = after - before;
  // 1000 images of 64 × 64 = 4 MB of pixels read and 4 MB written: the batch may keep its Log and result lists, never the images
  assert.ok(grown < 24 * 1048576, 'memory after the batch grew by ' + (grown / 1048576).toFixed(1) + ' MB');
  console.log('      memory growth over 1000 images: ' + (grown / 1048576).toFixed(2) + ' MB');
  t.close();
});

await test('Process › Batch › Convert…: formats, names, scale, 8-bit TIFF, skipped and unreadable files, missing folders', async () => {
  const t = await boot();
  const inDisk = t.disk({ 'a.tif': tiffOf(t.W, 8, 6, 1), 'b.tif': tiffOf(t.W, 8, 6, 2, { bd: 16 }), '.hidden.tif': tiffOf(t.W, 8, 6, 3), 'm.avi': new Uint8Array(10), 'junk.dat': new Uint8Array([1, 2, 3, 0, 9]), 'sub/': {} });
  const outDisk = t.disk({});
  t.grants.length = 0;
  t.grant('Data', inDisk, { mode: 'allow' });
  t.grant('Out', outDisk, { mode: 'allow' });
  t.page.prefs.input = ''; t.page.prefs.output = '';
  let r = await t.runF('run("Convert...", "output_format=PNG interpolation=None scale=1");', { texts: BTEXTS });
  // IJ.error of a command run() by a macro stops it with the box's text (F12)
  assert.equal(r.result.error && r.result.error.message, 'Please choose an input folder', 'no input folder');
  t.page.prefs.input = '/Data/'; t.page.prefs.output = '/Out/';
  r = await t.runF('run("Convert...", "output_format=PNG interpolation=None scale=0.5");', { texts: BTEXTS });
  assert.equal(r.result.error, null, JSON.stringify(r.result.error));
  assert.deepEqual(outDisk.tree().files.slice().sort(), ['a.png', 'b.png'], 'PNG files, extensions updated, dot / AVI files skipped');
  assert.ok(r.log.some((l) => /^IJ\.openImage\(\) returned null: \/Data\/junk\.dat$/.test(l)), 'an unreadable file is logged: ' + JSON.stringify(r.log));
  const a = await t.W.IJPicture.decode(outDisk.bytes('a.png'), 'png');
  assert.deepEqual([a.width, a.height, a.bitDepth], [4, 3, 8], 'scaled by 0.5 (nearest)');
  const b = await t.W.IJPicture.decode(outDisk.bytes('b.png'), 'png');
  assert.deepEqual([b.width, b.height, b.bitDepth], [4, 3, 16], 'a 16-bit image stays 16-bit in PNG');
  r = await t.runF('run("Convert...", "output_format=[8-bit TIFF] interpolation=None scale=1");', { texts: BTEXTS });
  const bt = await t.W.IJTiff.read(outDisk.bytes('b.tif'), 'b.tif');
  assert.equal(bt.bitDepth, 8, '8-bit TIFF converts a 16-bit image');
  r = await t.runF('run("Convert...", "output_format=BMP interpolation=None scale=1");', { texts: BTEXTS });
  assert.ok(outDisk.tree().files.indexOf('a.bmp') >= 0, 'BMP');
  t.close();
});

await test('Process › Batch › Measure…: label measurement on, Measure on each image, every image closed', async () => {
  const t = await boot();
  const inDisk = t.disk({ 'a.tif': tiffOf(t.W, 8, 6, 1), 'b.tif': tiffOf(t.W, 8, 6, 2), 'notes.txt': 'x', '.h.tif': tiffOf(t.W, 8, 6, 3) });
  t.grants.length = 0;
  t.grant('Data', inDisk, { mode: 'allow' });
  const r = await t.runF('run("Measure...", "choose=/Data/");\nprint(nImages);', { texts: BTEXTS });
  assert.equal(r.result.error, null, JSON.stringify(r.result.error));
  assert.deepEqual(t.page.measured, ['a.tif', 'b.tif'], 'each image measured, under its name');
  assert.ok(r.log.indexOf('IJ.openImage() returned null: /Data/notes.txt') >= 0, 'the text file: ' + JSON.stringify(r.log));
  assert.equal(r.log[r.log.length - 1], '0', 'no image left open');
  t.close();
});

console.log('test_ij_macro_batch_scale: ' + passed + ' passed');
