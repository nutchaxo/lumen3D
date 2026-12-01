// Regressions of the review of the finish phase of ImageJ macros in the Advanced Studio (DOCS/studio-advanced/macros/REVIEW-finish.md): each case
// runs the macro the review ran through the whole Studio under Node (the real page controller, worker, engine and packages) and checks the
// output of ij-1.54p.jar for the same macro (`java -cp ij-1.54p.jar ij.ImageJ -batch <macro>`, Fiji's JDK 21, en_US, UTC), re-run for this
// test. The harness opens one image of its own first: nImages is one more than the jar's.
//   H1  Plot.show makes the plot the current image (title, size, 8-bit, close() closes the plot and its window, not the image under it)
//   M1  Table.headings / String.getResultsHeadings carry the row-number and Label columns (ResultsTable.getColumnHeadings)
//   M2  Find Maxima output=List fills the Results table (Analyzer.resetCounter first)
//   M3  point selections are scaled, rotated and drawn at ImageJ's coordinates
//   M4  Fill and Clear refuse a point selection ("Area selection required")
//   M5  Coordinates… point mode, stack mode (front / back / z_unit) and the Stack.set?Unit lines of the Recorder
//   M6  Overlay.activateSelection gives back the element's stroke colour, width and fill
//   M7  the second minimization of ImageJ's Minimizer (Exponential Recovery, Gamma Variate)
//   M8  run() falls back on the LUT file names (Executer.loadLut)
//   M9  a point Measure has its bounding rectangle
//   L1  PointRoi.contains is an exact match (one makePoint: its rounded pixel)
//   L2  List.setMeasurements / getStatistics of a point selection
//   L3  getInfo("slice.label") of a single image = its Slice_Label property only
//   L4  EllipseRoi bounds, TextRoi type
//   R   File › Import › Raw of a type the hook reads, image sequences and AVI frames are charged against the budget before they exist
//
// Run: node tests/js/test_ij_macro_review_finish.mjs
process.env.TZ = 'UTC';
let finished = false;
process.on('exit', (code) => { if (!finished && code === 0) { console.error('FAIL: the test stopped before its end (a promise never settled)'); process.exitCode = 1; } });
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { DIR, EN } from './ij_harness.mjs';
import { fileBoot, folder } from './ij_macro_files_e2e_support.mjs';

for (const f of ['ij-macro-io.js', 'ij-macro-gfx.js', 'ij-macro-rec.js']) {
  if (!fs.existsSync(path.join(DIR, f))) { console.log('SKIP test_ij_macro_review_finish: ' + f + ' is absent'); finished = true; process.exit(0); }
}

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); } catch (err) { console.error('FAIL ' + name); throw err; }
}
const arr = (x) => Array.from(x || [], String);
/** One fresh Studio per macro: the log lines, or the error text. */
async function run(src, o) {
  const t = await fileBoot(o);
  try {
    const r = await t.runMacro(src);
    return { ok: r.ok, log: arr(t.macroLog()), error: r.ok ? null : r.error.message, t };
  } finally { t.close(); }
}
async function logOf(src, o) {
  const r = await run(src, o);
  assert.equal(r.ok, true, r.error);
  return r.log;
}

// ═══════════════════════════════════════ H1 ═══════════════════════════════════════
await test('H1: Plot.show = the current image ("p", 696x405, 8-bit); close() closes the plot, the image under it stays (jar: "p 696x405 8 2", "1 1")', async () => {
  const t = await fileBoot();
  const r = await t.runMacro('newImage("data","8-bit ramp",20,20,1); Plot.create("p","X","Y",newArray(1,2,3),newArray(3,1,2)); Plot.show();\n'
    + 'print(getTitle()+" "+getWidth()+"x"+getHeight()+" "+bitDepth()+" "+nImages+" "+getInfo("window.type"));\n'
    + 'selectImage("data"); print(getTitle()); selectImage("p"); print(getTitle());\n'
    + 'close(); print(nImages+" "+isOpen("data")+" "+getTitle());');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.deepEqual(arr(t.macroLog()), ['p 696x405 8 3 Plot', 'data', 'p', '2 1 data']);
  // close() of the plot's image closed its window too (ImageJ closes the PlotWindow)
  assert.ok(![...t.shell.windows.floats.values()].some((w) => w.spec && w.spec.title === 'p'), 'the plot window is closed');
  assert.deepEqual(t.net, [], 'no network');
  t.close();
});
await test('H1: in batch mode Plot.show is an image too and setBatchMode(false) never shows a second window of it (jar: "p 8 2")', async () => {
  const t = await fileBoot();
  const r = await t.runMacro('setBatchMode(true); newImage("data","8-bit ramp",20,20,1); Plot.create("p","X","Y",newArray(1,2,3),newArray(3,1,2)); Plot.show();\n'
    + 'print(getTitle()+" "+bitDepth()+" "+nImages); Plot.getValues(x,y); print(x.length+" "+y[0]); setBatchMode(false);');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.deepEqual(arr(t.macroLog()), ['p 8 3', '3 3']);
  // after the run: the plot's own image was the run's (ephemeral) and is gone; "data" stays
  const names = (await t.docs()).map((d) => d.name);
  assert.ok(!names.includes('p'), 'no document "p" after the run: ' + names.join(','));
  t.close();
});

// ═══════════════════════════════════════ M1 / M2 ═══════════════════════════════════════
await test('M1: headings with the row-number and Label columns (jar: " \\tLabel\\tA\\tB" twice)', async () => {
  assert.deepEqual(await logOf('setResult("Label",0,"x"); setResult("A",0,1); setResult("B",0,2); print("["+Table.headings+"]"); print("["+String.getResultsHeadings+"]");'),
    ['[ \tLabel\tA\tB]', '[ \tLabel\tA\tB]']);
  assert.deepEqual(await logOf('Table.create("t"); Table.set("c",0,1); print("["+Table.headings+"]"); Table.showRowNumbers(true); print("["+Table.headings+"]");'),
    ['[c]', '[ \tc]']);
});
await test('M2: Find Maxima output=List = X, Y in Results, the earlier rows gone (jar: "5 6 2", " \\tX\\tY")', async () => {
  assert.deepEqual(await logOf('newImage("m","8-bit black",20,20,1); setPixel(5,6,200); setPixel(14,12,150); setResult("Z",0,3);\n'
    + 'run("Find Maxima...","prominence=10 output=List"); print(getResult("X",0)+" "+getResult("Y",0)+" "+nResults); print("["+String.getResultsHeadings+"]");'),
  ['5 6 2', '[ \tX\tY]']);
});

// ═══════════════════════════════════════ M3 / M4 ═══════════════════════════════════════
await test('M3: a point selection scaled, rotated and drawn at ImageJ\'s coordinates (jar: "10 10", "40 0", "255 0")', async () => {
  assert.deepEqual(await logOf('newImage("a","8-bit black",12,12,1); makePoint(5,5); run("Scale... ","x=2 y=2"); getSelectionCoordinates(x,y); print(x[0]+" "+y[0]);'), ['10 10']);
  assert.deepEqual(await logOf('newImage("a","8-bit black",50,40,1); makePoint(5,5); run("Rotate...","rotate angle=90"); getSelectionCoordinates(x,y); print(x[0]+" "+y[0]);'), ['40 0']);
  assert.deepEqual(await logOf('newImage("a","8-bit black",12,12,1); setForegroundColor(255,255,255); makePoint(5,5); run("Draw","slice"); print(getPixel(5,5)+" "+getPixel(6,6));'), ['255 0']);
});
await test('M4: Fill and Clear refuse a point selection; nothing is filled (jar: "Area selection required")', async () => {
  const fill = await run('newImage("p","8-bit white",12,12,1); setBackgroundColor(0,0,0); makePoint(5,5); setForegroundColor(255,255,255); run("Fill","slice"); print(getPixel(0,0));');
  assert.equal(fill.ok, false);
  assert.equal(fill.error, EN.err.selNeedsArea);
  const clear = await run('newImage("p","8-bit white",12,12,1); makePoint(5,5); run("Clear","slice"); print(getPixel(0,0));');
  assert.equal(clear.ok, false);
  assert.equal(clear.error, EN.err.selNeedsArea);
});

// ═══════════════════════════════════════ M5 ═══════════════════════════════════════
await test('M5: Coordinates… point mode and stack mode (jar: "20 0", "1 1 2 pixels", "1 2 3")', async () => {
  assert.deepEqual(await logOf('newImage("c","8-bit black",100,50,1); makeRectangle(10,10,20,10); run("Coordinates...","left=0 right=40 top=0 bottom=20 x_unit=mm y_unit=[<same as x unit>]");\n'
    + 'makePoint(50,25); run("Coordinates...","x=0 y=0"); x=60;y=25; toScaled(x,y); print(x+" "+y);'), ['20 0']);
  assert.deepEqual(await logOf('newImage("s","8-bit black",20,20,4); run("Select None"); run("Coordinates...","left=0 right=20 top=0 bottom=20 front=0 back=8 x_unit=pixel y_unit=[<same as x unit>] z_unit=[<same as x unit>]");\n'
    + 'getVoxelSize(w,h,d,u); print(w+" "+h+" "+d+" "+u);'), ['1 1 2 pixels']);
  assert.deepEqual(await logOf('newImage("s","8-bit black",20,20,4); setSlice(3); makePoint(5,5); run("Coordinates...","x=1 y=2 z=3 x_unit=um y_unit=[<same as x unit>] z_unit=nm");\n'
    + 'x=5;y=5;z=2; toScaled(x,y,z); print(x+" "+y+" "+z);'), ['1 2 3']);
});
await test('M5: the Recorder writes Stack.setXUnit / setYUnit / setZUnit for a changed unit, before the command line (Coordinates.run :142-157)', async () => {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout });
  ctx.self = ctx;
  for (const f of ['ij-core.js', 'ij-analysis.js', 'ij-proc-shared.js', 'ij-proc-ov.js', 'ij-proc-ana.js', 'ij-macro-cmds.js', 'ij-macro-rec.js']) {
    vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
  }
  const m = ctx.IJMacroRec.create();
  m.open();
  const entry = ctx.IJMacroCmds.MACRO_COMMANDS.adjustCoordinates.dialogs[0];
  const fields = [{ id: 'left', type: 'number', value: 0, decimals: 2 }, { id: 'right', type: 'number', value: 100, decimals: 2 },
    { id: 'top', type: 'number', value: 0, decimals: 2 }, { id: 'bottom', type: 'number', value: 50, decimals: 2 },
    { id: 'front', type: 'number', value: 0, decimals: 2 }, { id: 'back', type: 'number', value: 4, decimals: 2 },
    { id: 'xUnit', type: 'string', value: 'pixel' }, { id: 'yUnit', type: 'string', value: '<same as x unit>' }, { id: 'zUnit', type: 'string', value: '<same as x unit>' }];
  const values = { left: 0, right: 40, top: 0, bottom: 20, front: 0, back: 8, xUnit: 'mm', yUnit: '<same as x unit>', zUnit: 'um' };
  const ctxOf = { docId: 1, title: 'img', bitDepth: 8, nSlices: 4, nC: 1, roi: null, fg: [255, 255, 255], bg: [0, 0, 0], sel: [255, 255, 0], blackBackground: false };
  m.onCommand({ phase: 'start', seq: 1, id: 'adjustCoordinates', name: 'Coordinates...', cls: 'A', source: 'menu', duringMacro: false });
  m.onCommand({ phase: 'end', seq: 1, id: 'adjustCoordinates', name: 'Coordinates...', cls: 'A', status: 'ok', file: null, before: ctxOf, after: ctxOf, created: [], closed: [],
    steps: [{ kind: 'dialog', index: 0, title: 'Image Coordinates', fields, offered: {}, values, entry }] });
  const text = m.text();
  const lines = text.split('\n').filter(Boolean);
  assert.deepEqual(lines.slice(0, 2), ['Stack.setXUnit("mm");', 'Stack.setZUnit("um");'], text);
  assert.ok(/^run\("Coordinates\.\.\.", "left=0 right=40 top=0 bottom=20 front=0 back=8"\);$/.test(lines[2]), text);
});

// ═══════════════════════════════════════ M6 / M7 / M8 / M9 ═══════════════════════════════════════
await test('M6: Overlay.activateSelection gives the element\'s stroke, width and fill back (jar: "red 2", "green 3 none", "none 0 green")', async () => {
  assert.deepEqual(await logOf('newImage("o","8-bit black",40,40,1); makeLine(1,1,20,20); Overlay.addSelection("red",2); run("Select None"); Overlay.activateSelection(0); print(Roi.getStrokeColor+" "+getValue("selection.width"));'), ['red 2']);
  assert.deepEqual(await logOf('newImage("o","8-bit black",40,40,1); makeRectangle(2,2,10,10); Overlay.addSelection("green",3); run("Select None"); Overlay.activateSelection(0); print(Roi.getStrokeColor+" "+getValue("selection.width")+" "+Roi.getFillColor);'), ['green 3 none']);
  assert.deepEqual(await logOf('newImage("o","8-bit black",40,40,1); makeRectangle(2,2,10,10); Overlay.addSelection("blue",0,"#ff00ff00"); run("Select None"); Overlay.activateSelection(0); print(Roi.getStrokeColor+" "+getValue("selection.width")+" "+Roi.getFillColor);'), ['none 0 green']);
});
await test('M7: Exponential Recovery / Gamma Variate with the second minimization (jar: "-1.0373 -0.6884 0.8410 0.9998", "-101.3355 0.0000 75.8220 91.5113 0.9998")', async () => {
  const xy = 'x=newArray(1,2,3,4,5,6,7,8); y=newArray(2.1,3.9,8.2,15.8,33,62,130,255);';
  assert.deepEqual(await logOf(xy + 'Fit.doFit("Exponential Recovery",x,y); print(d2s(Fit.p(0),4)+" "+d2s(Fit.p(1),4)+" "+d2s(Fit.p(2),4)+" "+d2s(Fit.rSquared,4));'), ['-1.0373 -0.6884 0.8410 0.9998']);
  assert.deepEqual(await logOf(xy + 'Fit.doFit("Gamma Variate",x,y); print(d2s(Fit.p(0),4)+" "+d2s(Fit.p(1),4)+" "+d2s(Fit.p(2),4)+" "+d2s(Fit.p(3),4)+" "+d2s(Fit.rSquared,4));'), ['-101.3355 0.0000 75.8220 91.5113 0.9998']);
});
await test('M8: run() falls back on the LUT file names: "16_colors" runs, the Fiji LUTs of a later phase are refused by name, not "Unrecognized command"', async () => {
  assert.deepEqual(await logOf('newImage("l","8-bit ramp",20,20,1); run("16_colors"); print("ok");'), ['ok']);
  for (const [name, lut] of [['glasbey_on_dark', 'glasbey on dark'], ['viridis', 'mpl-viridis'], ['Glasbey', 'glasbey'], ['5_ramps', '5 ramps'], ['blue_orange_icb', 'blue orange icb'], ['Cyan_Hot', 'Cyan Hot']]) {
    const r = await run('newImage("l","8-bit ramp",20,20,1); run("' + name + '");');
    assert.equal(r.ok, false, name);
    assert.ok(r.error.indexOf(lut) >= 0 && r.error.indexOf('Unrecognized') < 0, name + ': ' + r.error);
  }
  const u = await run('newImage("l","8-bit ramp",20,20,1); run("fire_x");');
  assert.equal(u.error, 'Unrecognized command: "fire_x"');
});
await test('M9: a point Measure has BX, BY, Width, Height (jar: "7 8 1 1 7"; calibrated "1.5 1 0.5 0.25 | 4 2 0.5 0.25")', async () => {
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",20,20,1); makePoint(7,8); run("Set Measurements...","area mean centroid bounding redirect=None decimal=3"); run("Measure"); print(getResult("BX",0)+" "+getResult("BY",0)+" "+getResult("Width",0)+" "+getResult("Height",0)+" "+getResult("X",0));'), ['7 8 1 1 7']);
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",20,20,1); run("Properties...","unit=um pixel_width=0.5 pixel_height=0.25 voxel_depth=1"); makeSelection("point",newArray(3,7.6),newArray(4,8.2)); run("Set Measurements...","area mean centroid bounding redirect=None decimal=3"); run("Measure"); print(getResult("BX",0)+" "+getResult("BY",0)+" "+getResult("Width",0)+" "+getResult("Height",0)+" | "+getResult("BX",1)+" "+getResult("BY",1)+" "+getResult("Width",1)+" "+getResult("Height",1));'),
    ['1.5 1 0.5 0.25 | 4 2 0.5 0.25']);
});

// ═══════════════════════════════════════ L1–L4 ═══════════════════════════════════════
await test('L1: PointRoi.contains (jar: "1 0", "0 1 0", "0 0 0 0")', async () => {
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",100,100,1); makePoint(20,30.25); print(selectionContains(20,30)+" "+selectionContains(20,31));'), ['1 0']);
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",100,100,1); makePoint(20.4,30.6); print(selectionContains(20,30)+" "+selectionContains(20,31)+" "+selectionContains(21,31));'), ['0 1 0']);
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",100,100,1); makeSelection("point",newArray(20,40.7),newArray(30.25,10)); print(selectionContains(20,30)+" "+Roi.contains(20,30)+" "+selectionContains(40,10)+" "+selectionContains(41,10));'), ['0 0 0 0']);
});
await test('L2: List.setMeasurements and getStatistics of a point selection (jar: "64.0 5.5 5.699999809265137", "76"; "2 102 38 166"; "0.125 166", "1 166")', async () => {
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",20,20,1); makePoint(5.5,5.7); List.setMeasurements; print(List.getValue("Mean")+" "+List.getValue("X")+" "+List.getValue("Y")); getStatistics(a,m); print(m);'),
    ['64.0 5.5 5.699999809265137', '76']);
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",20,20,1); makeSelection("point",newArray(3,12.6),newArray(4,8.2)); getStatistics(a,m,mn,mx); print(a+" "+m+" "+mn+" "+mx);'), ['2 102 38 166']);
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",20,20,1); run("Properties...","unit=um pixel_width=0.5 pixel_height=0.25 voxel_depth=1"); makePoint(12.6,8.2); getStatistics(a,m); print(a+" "+m); getRawStatistics(n,m2); print(n+" "+m2);'), ['0.125 166', '1 166']);
});
await test('L3: getInfo("slice.label") of a single image ignores setMetadata("Label") (jar: "[]")', async () => {
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",20,20,1); setMetadata("Label","single.tif\\nline2"); print("["+getInfo("slice.label")+"]");'), ['[]']);
});
await test('L4: EllipseRoi bounds and TextRoi type (jar: "9 14 31 16", "2 5 60 42", "text 0")', async () => {
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",80,80,1); makeEllipse(10,20,40,25,0.5); getSelectionBounds(x,y,w,h); print(x+" "+y+" "+w+" "+h);'), ['9 14 31 16']);
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",80,80,1); makeEllipse(3.3,7.1,61.2,44.9,0.31); getSelectionBounds(x,y,w,h); print(x+" "+y+" "+w+" "+h);'), ['2 5 60 42']);
  assert.deepEqual(await logOf('newImage("p","8-bit ramp",80,80,1); makeText("Hello",5,5); print(Roi.getType+" "+selectionType());'), ['text 0']);
});

// ═══════════════════════════════════════ R: memory ═══════════════════════════════════════
await test('R-M1: Import › Raw of a 1-bit file asking for 100 × 10000 × 10000 is refused before a plane exists', async () => {
  const t = await fileBoot();
  await t.grantFolder(folder('Data', { 'x.raw': new Uint8Array(64) }), { mode: 'allow' });
  const r = await t.runMacro('run("Raw...", "open=/Data/x.raw image=[1-bit Bitmap] width=10000 height=10000 number=100");');
  assert.equal(r.ok, false);
  assert.equal(r.error.message, EN.err.macFileTooLarge.replace('{path}', '/Data/x.raw'));
  // and a small one of the same type still opens
  const ok = await t.runMacro('run("Raw...", "open=/Data/x.raw image=[1-bit Bitmap] width=16 height=8 number=1"); print(getWidth()+" "+getHeight()+" "+bitDepth());');
  assert.equal(ok.ok, true, JSON.stringify(ok.error));
  assert.deepEqual(arr(t.macroLog()).slice(-1), ['16 8 8']);
  t.close();
});
await test('R-M2: File.openSequence of more planes than the budget holds is refused (a running charge, not one plane at a time)', async () => {
  const t = await fileBoot({ boot: { budgetBytes: 4 * 1024 * 1024 } });
  const disk = folder('Data', { 'readme.txt': 'x' });
  await t.grantFolder(disk, { mode: 'allow' });
  const save = await t.runMacro('setBatchMode(true); File.makeDirectory("/Data/seq"); for (i = 0; i < 48; i++) { newImage("s"+i, "16-bit ramp", 256, 256, 1); saveAs("Tiff", "/Data/seq/s_" + IJ.pad(i, 2) + ".tif"); close(); } print("saved");');
  assert.equal(save.ok, true, JSON.stringify(save.error));
  const r = await t.runMacro('File.openSequence("/Data/seq/"); print(nSlices);');
  assert.equal(r.ok, false, 'refused: ' + arr(t.macroLog()).join('|'));
  // refused while the planes pile up: at a plane (no room for it) or at the next file to read (no room for its bytes beside them)
  const m = /^\/Data\/seq\/(s_\d\d\.tif)/.exec(r.error.message);
  const tooLargeFile = !!m && r.error.message === EN.err.macFileTooLarge.replace('{path}', '/Data/seq/' + m[1]);
  assert.ok(r.error.message === EN.err.macNoMemory || tooLargeFile, r.error.message);
  // a sequence that fits still opens
  const ok = await t.runMacro('File.openSequence("/Data/seq/", "count=4"); print(nSlices);');
  assert.equal(ok.ok, true, JSON.stringify(ok.error));
  assert.deepEqual(arr(t.macroLog()).slice(-1), ['4']);
  t.close();
});
await test('R-M3: an AVI whose header asks for frames larger than the budget is refused before a frame exists (open() and Import › AVI)', async () => {
  const t = await fileBoot();
  const disk = folder('Data', { 'readme.txt': 'x' });
  await t.grantFolder(disk, { mode: 'allow' });
  const save = await t.runMacro('setBatchMode(true); newImage("m","8-bit ramp",16,8,2); run("AVI... ", "compression=Uncompressed frame=7 save=/Data/m.avi"); close(); print("saved");');
  assert.equal(save.ok, true, JSON.stringify(save.error));
  const b = disk.bytes('m.avi');
  assert.ok(b && b.length > 0, 'the AVI was written');
  // avih.dwWidth (offset 32 in the avih chunk) = 2^30: one 8-bit frame of 2^30 × 8 bytes, the stored rows still 16 bytes wide (strf biWidth)
  const at = Buffer.from(b).indexOf('avih');
  assert.ok(at > 0, 'an avih chunk');
  const big = b.slice();
  new DataView(big.buffer).setUint32(at + 8 + 32, 1 << 30, true);
  disk._store.walk(['m.avi']).bytes = big;
  for (const src of ['open("/Data/m.avi");', 'run("AVI...", "open=/Data/m.avi");']) {
    const r = await t.runMacro(src);
    assert.equal(r.ok, false, src);
    assert.equal(r.error.message, EN.err.macNoMemory, src + ': ' + r.error.message);
  }
  t.close();
});

await test('R-M4: Flatten and Plot.makeHighResolution: the RGB image comes from the RGBA picture split in the worker; a picture the engine has no room for is refused before its canvas exists', async () => {
  const t = await fileBoot({ boot: { budgetBytes: 6 * 1024 * 1024 } });
  // the worker splits an RGBA picture (doc.import image.rgba): R, G, B planes of an RGB image, the alpha dropped
  const rgba = new Uint8ClampedArray(2 * 2 * 4);
  rgba.set([10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 0, 100, 110, 120, 255]);
  const res = await t.engine('doc.import', { image: { name: 'pic', width: 2, height: 2, rgba } });
  const d = t.worker.engine.inspectDoc(res.docId);
  assert.equal(d.channels.length, 3);
  assert.deepEqual(Array.from(d.channels[0].planes[0]), [10, 40, 70, 100]);
  assert.deepEqual(Array.from(d.channels[2].planes[0]), [30, 60, 90, 120]);
  // the page hands addDoc the RGBA array as it is: no per-pixel loop on its thread
  const host = vm.runInContext('IJMacroHostExt', t.page).find((e) => e.id === 'ov');
  const calls = [];
  const fakeApi = { freeBytes: () => Infinity, addDoc: async (img) => { calls.push(img); return 99; } };
  const r1 = await host.rpc['plot.image'](fakeApi, { width: 40, height: 20, title: 'hr', plot: { title: 'p', series: [], style: { frame: { w: 600, h: 340 } } } });
  assert.equal(r1.docId, 99);
  assert.ok(calls[0].rgba && calls[0].rgba.length === 40 * 20 * 4 && !calls[0].channels, 'addDoc({ rgba })');
  await assert.rejects(host.rpc['plot.image']({ freeBytes: () => 1000, addDoc: async () => 1 }, { width: 40, height: 20, title: 'hr', plot: { title: 'p', series: [] } }),
    (e) => e.code === 'IJ_OVER_BUDGET', 'refused before the canvas');
  const big = await t.runMacro('newImage("g","8-bit ramp",1000,1000,1); makeRectangle(2,2,10,10); Overlay.addSelection("red"); run("Select None"); run("Flatten");');
  assert.equal(big.ok, false, 'refused');
  assert.equal(big.error.message, EN.err.overBudget);
  const hr = await t.runMacro('Plot.create("p","x","y",newArray(1,2),newArray(1,2)); Plot.makeHighResolution("hr", 8);');
  assert.equal(hr.ok, false, 'refused');
  assert.equal(hr.error.message, EN.err.overBudget);
  t.close();
});

finished = true;
console.log('test_ij_macro_review_finish: ' + passed + ' passed');
process.exit(0);
