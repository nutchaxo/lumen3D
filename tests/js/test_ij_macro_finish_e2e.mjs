// End to end: the finish phase of ImageJ macros in the Advanced Studio, one realistic lab macro per package, through the whole Studio under
// Node — the real page controller (ij-app.js, ij-cmds-*.js, ij-view.js), the real worker (engine, packages, ij-macro-lang.js, ij-macro-vfs.js,
// ij-macro-params.js, ij-macro-math.js, ij-macro-io.js, ij-macro-gfx.js, ij-proc-macro.js) and the file system fakes (a granted user folder,
// OPFS, IndexedDB). Every network API of both realms is a spy that must stay silent.
//
// The expected lines are the output of ij-1.54p.jar for the same macros (`java -cp ij-1.54p.jar ij.ImageJ -batch <macro>`, Fiji's JDK 21,
// root locale), the folder of the file scenario being a temporary directory there and /Data/ here:
//   PA  doWand + ROI Manager AND / Fill (the lines the Recorder writes for a wand / manager session)
//   PB  an overlay, a plot, Plot.getValues and a straight-line fit
//   PC  Process › Math › Macro whose code prints (ImageMath.applyMacro: print() goes to the Log)
//   PD  File.openSequence of TIFFs a loop saved, saveAs GIF of the stack and BMP of a plane, both read back
//   PE  Analyze Particles on a calibrated, thresholded 16-bit image; the engine watchdog's Restart and the recovery offer
//
// Run: node tests/js/test_ij_macro_finish_e2e.mjs
process.env.TZ = 'UTC';
let finished = false;
process.on('exit', (code) => { if (!finished && code === 0) { console.error('FAIL: the test stopped before its end (a promise never settled)'); process.exitCode = 1; } });
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { boot, until, sleep, DIR } from './ij_harness.mjs';
import { fileBoot, folder } from './ij_macro_files_e2e_support.mjs';

for (const f of ['ij-macro-io.js', 'ij-macro-gfx.js', 'ij-macro-math.js']) {
  if (!fs.existsSync(path.join(DIR, f))) { console.log('SKIP test_ij_macro_finish_e2e: ' + f + ' is absent'); finished = true; process.exit(0); }
}

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); } catch (err) { console.error('FAIL ' + name); throw err; }
}
const J = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const arr = (x) => Array.from(x || [], String);
async function runOk(t, src) {
  const r = await t.runMacro(src);
  assert.equal(r.ok, true, JSON.stringify(r.error));
  return r;
}

// ═══════════════════════════════════════ PA: wand + ROI Manager ═══════════════════════════════════════
await test('PA: doWand, roiManager Add / Select / AND / Fill / count on two blobs = ij-1.54p.jar', async () => {
  const t = await fileBoot();
  await runOk(t, [
    'setBatchMode(true);',
    'newImage("blobs","8-bit black",40,30,1);',
    'setColor(200); fillOval(4,4,12,12); fillOval(20,8,14,14);',
    'doWand(8,8); roiManager("Add");',
    'makeRectangle(6,6,20,10); roiManager("Add");',
    'roiManager("Select", newArray(0,1)); roiManager("AND"); getStatistics(area); print("and " + area + " " + selectionType());',
    'roiManager("Select", 0); setColor(50); roiManager("Fill"); print(getPixel(8,8)+" "+getPixel(25,12));',
    'print(roiManager("count"));'
  ].join('\n'));
  // jar: AND = the composite of the traced blob and the rectangle (type 4: traced); Fill uses the foreground colour (white), not setColor
  assert.deepEqual(arr(t.macroLog()), ['and 88 4', '255 200', '2']);
  assert.deepEqual(t.net, [], 'no network');
  t.close();
});

// ═══════════════════════════════════════ PB: overlay, plot, fit ═══════════════════════════════════════
await test('PB: Overlay.addSelection / drawRect / size, Plot.create + show + getValues, Fit.doFit straight line = ij-1.54p.jar', async () => {
  const t = await fileBoot();
  // not in batch mode: the image stays open with its overlay after the run
  await runOk(t, [
    'newImage("ramp","8-bit ramp",64,16,1);',
    'makeLine(0,8,63,8);',
    'Overlay.addSelection; Overlay.drawRect(2,2,10,5); print(Overlay.size);',
    'run("Select None");',
    'x = newArray(0,1,2,3,4,5); y = newArray(1.2,2.9,5.1,7.0,8.8,11.1);',
    'Plot.create("p","x","y",x,y); Plot.show();',
    'Plot.getValues(px,py); print(px.length+" "+py[5]);',
    'Fit.doFit("Straight Line", px, py); print(d2s(Fit.p(0),4)+" "+d2s(Fit.p(1),4)+" "+d2s(Fit.rSquared,4));'
  ].join('\n'));
  assert.deepEqual(arr(t.macroLog()), ['2', '6 11.1', '1.0810 1.9743 0.9986']);
  // the overlay is the image's annotations (FINISH.md §5.1): the line and the rectangle
  const ramp = (await t.docs()).find((d) => d.name === 'ramp');
  assert.ok(ramp, 'the ramp image');
  const ann = t.view(ramp.docId) && t.view(ramp.docId).annotations;
  assert.ok(ann && Array.isArray(ann.items) && ann.items.length === 2, 'two overlay elements: ' + JSON.stringify(ann && ann.items && ann.items.map((i) => i.kind)));
  assert.deepEqual(t.net, [], 'no network');
  t.close();
});

// ═══════════════════════════════════════ PC: Math › Macro with print() ═══════════════════════════════════════
await test('PC: Process › Math › Macro doubles a ramp and its print() reaches the Log (ImageMath.applyMacro) = ij-1.54p.jar', async () => {
  const t = await fileBoot();
  await runOk(t, [
    'setBatchMode(true);',
    'newImage("m","8-bit ramp",16,4,1);',
    'run("Macro...", "code=[v=v*2; if (x==1 && y==0) print(\\"px \\" + v);]");',
    'print(getPixel(1,0)+" "+getPixel(15,3));'
  ].join('\n'));
  assert.deepEqual(arr(t.macroLog()), ['px 32', '32 255']);
  t.close();
});

// ═══════════════════════════════════════ PD: image sequence, GIF, BMP ═══════════════════════════════════════
await test('PD: TIFFs saved in a loop, File.openSequence, saveAs GIF (stack) and BMP (plane), read back = ij-1.54p.jar; the files land in the granted folder', async () => {
  const t = await fileBoot();
  const disk = folder('Data', { 'readme.txt': 'lab data' });
  await t.grantFolder(disk, { mode: 'allow' });
  await runOk(t, [
    'setBatchMode(true);',
    'D = "/Data/";',
    'File.makeDirectory(D + "seq");',
    'for (i = 1; i <= 3; i++) {',
    '  newImage("img_" + i, "8-bit black", 12, 8, 1);',
    '  setColor(i * 40); fillRect(i, 1, 4, 3);',
    '  saveAs("Tiff", D + "seq/img_00" + i + ".tif"); close();',
    '}',
    'File.openSequence(D + "seq/");',
    'print(nSlices + " " + getWidth() + "x" + getHeight() + " " + getTitle());',
    'setSlice(2); print(getPixel(2, 1) + " " + getInfo("slice.label"));',
    'File.makeDirectory(D + "out");',
    'saveAs("Gif", D + "out/stack.gif");',
    'close();',
    'open(D + "seq/img_003.tif");',
    'saveAs("BMP", D + "out/three.bmp"); close();',
    'open(D + "out/three.bmp"); print(bitDepth() + " " + getPixel(3, 1) + " " + getPixel(0, 0));',
    'open(D + "out/stack.gif"); print(nSlices + " " + bitDepth());',
    'setSlice(3); print(getPixel(3, 2));',
    'list = getFileList(D + "out"); Array.sort(list); print(String.join(list));'
  ].join('\n'));
  assert.deepEqual(arr(t.macroLog()), ['3 12x8 seq', '80 img_002', '8 120 0', '3 8', '120', 'stack.gif, three.bmp']);
  // the bytes are on the user's disk: a GIF89a and a BMP
  const gif = disk.bytes('out/stack.gif'), bmp = disk.bytes('out/three.bmp');
  assert.equal(Buffer.from(gif.subarray(0, 6)).toString('latin1'), 'GIF89a');
  assert.equal(Buffer.from(bmp.subarray(0, 2)).toString('latin1'), 'BM');
  assert.deepEqual(t.net, [], 'no network');
  t.close();
});

// ═══════════════════════════════════════ PE: particles on 16-bit, watchdog ═══════════════════════════════════════
await test('PE: Analyze Particles on a calibrated (0.5 µm) thresholded 16-bit image: two particles, calibrated areas, centroids = ij-1.54p.jar', async () => {
  const t = await fileBoot();
  await runOk(t, [
    'setBatchMode(true);',
    'newImage("p","16-bit black",40,30,1);',
    'setColor(3000); fillRect(2,2,6,6); fillRect(20,10,8,5); setColor(800); fillRect(30,20,3,3);',
    'setColor(5000); fillRect(4,4,2,2);',
    'run("Properties...", "channels=1 slices=1 frames=1 pixel_width=0.5 pixel_height=0.5 voxel_depth=1 unit=um");',
    'setThreshold(1000, 65535);',
    'run("Set Measurements...", "area mean centroid redirect=None decimal=3");',
    'run("Analyze Particles...", "display clear");',
    'print(nResults); for(i=0;i<nResults;i++) print(d2s(getResult("Area",i),3)+" "+d2s(getResult("Mean",i),3)+" "+d2s(getResult("X",i),3)+" "+d2s(getResult("Y",i),3));'
  ].join('\n'));
  // the 800-valued square is below the threshold; the 5000 square raises the first particle's mean
  assert.deepEqual(arr(t.macroLog()), ['2', '9.000 3222.222 2.500 2.500', '10.000 3000.000 12.000 6.250']);
  assert.deepEqual(t.net, [], 'no network');
  t.close();
});

const isWatchdog = (cfg) => !!cfg && Array.isArray(cfg.options) && cfg.options.some((o) => o.id === 'restart') && cfg.options.some((o) => o.id === 'wait');
const isRecovery = (cfg) => !!cfg && Array.isArray(cfg.options) && cfg.options.some((o) => o.id === 'recover');
await test('PE: after a macro changed an image, an engine that stops answering is offered Restart (never killed unasked); Restart = a new worker and the recovery offer', async () => {
  const t = await boot({ channels: 1 });
  await t.open();
  const r = await t.runMacro('run("Invert"); print("inverted");');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.deepEqual(arr(t.macroLog()), ['inverted']);
  t.IJApp._test.watchdog({ pingMs: 30, hangMs: 250, hangLongMs: 2000, abortGraceMs: 120 });
  const first = t.worker;
  const nWorkers = t.workers.length;
  // nothing reaches the engine any more and nothing comes back
  t.log.intercept = (m) => (m.cmd ? new Promise(() => {}) : undefined);
  t.script.nextAsk = 'restart';
  await until(() => t.script.asks.some(isWatchdog), 'the watchdog question', 4000);
  await until(() => t.workers.length > nWorkers, 'Restart engine starts a new worker', 4000);
  assert.equal(first.dead, true, 'the silent worker is terminated on the operator\'s Restart');
  t.log.intercept = null;
  await until(() => t.script.asks.some(isRecovery), 'the recovery offer after the restart', 4000);
  // the new engine answers: the page is usable again
  await sleep(50);
  t.IJApp._test.watchdog({ pingMs: 5000, hangMs: 20000, hangLongMs: 60000, abortGraceMs: 3000 });
  await t.close();
});

console.log('test_ij_macro_finish_e2e: ' + passed + ' passed');
finished = true;
