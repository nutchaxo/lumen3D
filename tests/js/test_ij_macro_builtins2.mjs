// The finish-phase built-ins of the Advanced Studio macros (FINISH.md package PA) against ImageJ 1.54p: every case of
// tests/fixtures/ij-macro/builtins/<group>/<case>.ijm runs through the REAL worker runtime (engine + language + package `macro`, a
// scripted page, tests/js/ij_macro_rt_support.mjs) and must print what the jar printed (tests/fixtures/ij-macro/builtins-golden.json,
// tools/ij_fixtures/macro/run_builtins.sh): Color.*, Image.*, Property.*, getInfo keys, shift / alt combining, makePoint options,
// saveSettings, setLut lengths, newImage("32-bit int"), Stack.setDimensions / swap, Table.applyMacro / showArrays, call() errors,
// doWand, Roi.* members. An error case stops with ImageJ's message on ImageJ's line. ACCEPTED lists the documented deviations.
//
// Run: node tests/js/test_ij_macro_builtins2.mjs [filter]
import assert from 'node:assert/strict';
import { rt, okRun, runGoldenSuite } from './ij_macro_rt_support.mjs';

export const ACCEPTED = {
  // the Studio's Fit Spline keeps a closed spline without its repeated closing vertex (99 points where the jar lists 100)
  'roi/splines': 'closed spline: 99 vertices (the repeated closing vertex is not kept)',
  // a multi-channel image is a composite in the Studio (ImageJ's setDimensions leaves a plain ImagePlus: is("composite") 0)
  'stack/dimensions': 'is("composite") is 1 for any multi-channel image of the Studio',
  // the Studio has no signed 32-bit integer image (a float plane would lose the jar's own ramp values above 2^24): refused
  'newimage/int32': 'newImage("32-bit int") refused (no signed 32-bit integer image kind)'
};
/* The page commands the cases use (the scripted page knows no menu command): Select None removes the selection. */
function page(t) {
  t.page.answers.run = (a, pg) => {
    if (a.name === 'Select None') { pg.selections[a.current] = null; return { status: 'ok', current: a.current, created: [], closed: [] }; }
    return { status: 'unrecognized', text: 'Unrecognized command: "' + a.name + '"', current: pg.current, created: [], closed: [] };
  };
}

// Roi.setGroup colours a selection from the Glasbey LUT of the jar's luts folder, which the Studio does not ship: the group is kept,
// the colour is not (line 8 of roi/members, "3 green"); every other line of the case is compared
const IGNORE_LINES = { 'roi/members': [8] };
const only = process.argv[2] || null;
const r = await runGoldenSuite('builtins', 'builtins-golden.json', { only, skip: ACCEPTED, ignoreLines: IGNORE_LINES, page, rt: { packages: ['multi', 'geom', 'roi', 'ana', 'sel', 'io', 'stk'] } });
for (const f of r.failed) console.log('FAIL ' + f.key + '\n   ' + f.why.join('\n   '));
for (const s of r.skipped) console.log('ACCEPTED ' + s);

// ---------------------------------------------------------------- the page contract of the new built-ins (FINISH.md §3, §4.1)
{
  const t = await rt({ packages: ['multi', 'geom', 'roi', 'ana', 'sel', 'io', 'stk'] });
  const J = (x) => JSON.parse(JSON.stringify(x));
  const seen = {};
  for (const m of ['image.info', 'view.geometry', 'window.text', 'image.rename', 'dialog.show', 'run']) {
    t.page.answers[m] = (a, pg) => {
      (seen[m] = seen[m] || []).push(J(a));
      if (m === 'image.info') return { text: 'Title: x\nWidth:  4 pixels' };
      if (m === 'view.geometry') return { zoom: 2, src: { x: 1, y: 2, w: 3, h: 4 }, win: { x: 10, y: 20, w: 300, h: 400 }, cursor: { x: 5.7, y: 6.2, flags: 17 }, screen: { w: 1280, h: 720 }, capsLock: true };
      if (m === 'window.text') return { text: 'the text window' };
      if (m === 'image.rename') { const im = pg.images.find((x) => x.docId === a.docId); if (im) im.title = a.title; return {}; }
      if (m === 'dialog.show') { const values = {}; for (const fld of a.fields) if (fld.type !== 'message' && fld.type !== 'image') values[fld.id] = fld.value; values.__button = 'no'; return { values }; }
      return { status: 'ok', current: a.current, created: [], closed: [] };
    };
  }
  // getInfo() / getImageInfo() / window.contents: the page's Show Info text
  let log = okRun(await t.run('newImage("x", "8-bit black", 4, 4, 1); print(getImageInfo()); print(getInfo()); print(getInfo("window.contents"));'));
  assert.deepEqual(log, ['Title: x\nWidth:  4 pixels', 'Title: x\nWidth:  4 pixels', 'Title: x\nWidth:  4 pixels']);
  assert.ok(seen['image.info'].every((a) => a.docId !== undefined && a.docId !== null));
  // the view: zoom, displayed area, window, cursor (ImageJ's flags), screen
  log = okRun(await t.run('print(getZoom()); getDisplayedArea(x, y, w, h); print(x+" "+y+" "+w+" "+h); getLocationAndSize(x, y, w, h); print(x+" "+y+" "+w+" "+h); getCursorLoc(x, y, z, f); print(x+" "+y+" "+z+" "+f); print(screenWidth+" "+screenHeight);'));
  assert.deepEqual(log, ['2', '1 2 3 4', '10 20 300 400', '5 6 0 17', '1280 720']);
  // a batch image has no window: ImageJ's answers, no page call
  const n0 = seen['view.geometry'].length;
  log = okRun(await t.run('setBatchMode(true); newImage("b", "8-bit black", 6, 5, 1); print(getZoom()); getDisplayedArea(x, y, w, h); print(x+" "+y+" "+w+" "+h);'));
  assert.deepEqual(log, ['1', '0 0 6 5']);
  assert.equal(seen['view.geometry'].length, n0, 'no view.geometry for a batch image');
  // rename keeps the title exactly (§6.3 exact)
  log = okRun(await t.run('newImage("y", "8-bit black", 4, 4, 1); rename("  spaced  "); print("["+getTitle()+"]");'));
  assert.deepEqual(log, ['[  spaced  ]']);
  const rn = seen['image.rename'][seen['image.rename'].length - 1];
  assert.equal(rn.title, '  spaced  '); assert.equal(rn.exact, true);
  // write ops: property.set (Info included), paste.mode, roi.defaults
  let w0 = t.page.writes.length;
  okRun(await t.run('newImage("p", "8-bit black", 4, 4, 1); Property.set("a", "1"); setMetadata("Info", "k: v"); setPasteMode("transparent-zero"); Roi.setDefaultGroup(4); Roi.setDefaultStrokeWidth(2);'));
  const ws = t.page.writes.slice(w0).filter((x) => ['property.set', 'paste.mode', 'roi.defaults'].indexOf(x[0]) >= 0).map((x) => [x[0], J(x[1])]);
  assert.deepEqual(ws.map((x) => x[0]), ['property.set', 'property.set', 'paste.mode', 'roi.defaults', 'roi.defaults']);
  assert.equal(ws[0][1].key, 'a'); assert.equal(ws[0][1].value, '1');
  assert.equal(ws[1][1].key, 'Info'); assert.equal(ws[1][1].value, 'k: v');
  assert.deepEqual(ws[2][1], { mode: 'Transparent-zero' });
  assert.deepEqual(ws[3][1], { group: 4 }); assert.deepEqual(ws[4][1], { strokeWidth: 2 });
  // the properties come back with the mirror (images[i].props) in the next run
  log = okRun(await t.run('print(Property.get("a")+"|"+getInfo("k"));'));
  assert.deepEqual(log, ['1|v']);
  okRun(await t.run('Roi.setDefaultGroup(0); Roi.setDefaultStrokeWidth(0);'));
  // Image.copy / Image.paste: Edit › Copy, then a selection of the copied size at (x, y), the mode set and restored around Paste
  w0 = t.page.writes.length;
  const r0 = (seen.run || []).length;
  okRun(await t.run('newImage("c", "8-bit black", 10, 10, 1); makeRectangle(1, 1, 3, 2); Image.copy; Image.paste(5, 6, "Add");'));
  assert.deepEqual((seen.run || []).slice(r0).map((a) => a.name), ['Copy', 'Paste']);
  const pw = t.page.writes.slice(w0).filter((x) => x[0] === 'paste.mode').map((x) => x[1].mode);
  assert.deepEqual(pw, ['Add', 'Transparent-zero'], 'the transfer mode is set for the paste, then the previous one comes back');
  const rs = t.page.writes.slice(w0).filter((x) => x[0] === 'roi.set').map((x) => J(x[1].roi)).pop();
  assert.deepEqual([rs.x, rs.y, rs.w, rs.h], [5, 6, 3, 2]);
  okRun(await t.run('setPasteMode("Copy");'));
  // Dialog.* wire fields (§4.1)
  log = okRun(await t.run('Dialog.create("D"); Dialog.addMessage("hello", 14, "red"); Dialog.setInsets(5, 10, 2); Dialog.addNumber("n", 3); Dialog.addToSameRow(); Dialog.addCheckbox("c", true);\n' +
    'Dialog.addCheckboxGroup(2, 2, newArray("a", "b", "c"), newArray(1, 0, 1)); Dialog.addHelp("https://imagej.net/ij/docs/"); Dialog.setLocation(30, 40); Dialog.enableYesNoCancel("Go", "Stop");\n' +
    'Dialog.show(); print(Dialog.getNumber()+" "+Dialog.getCheckbox()+" "+Dialog.getYesNoCancel()); Dialog.getLocation(x, y); print(x+" "+y);'));
  assert.deepEqual(log, ['3.0 1 no', '30 40'], 'Dialog.getNumber is ""+double in the jar');
  const spec = seen['dialog.show'].pop();
  assert.deepEqual(spec.fields[0], { id: 'f0', type: 'message', label: 'hello', fontSize: 14, color: '#ff0000' });
  assert.deepEqual(spec.fields[1].insets, { top: 5, left: 10, bottom: 2 });
  assert.equal(spec.fields[2].sameRow, true);
  assert.deepEqual(spec.fields.slice(3).map((x) => x.grid), [{ group: 'g3', columns: 2 }, { group: 'g3', columns: 2 }, { group: 'g3', columns: 2 }]);
  assert.deepEqual(spec.help, { url: 'https://imagej.net/ij/docs/' });
  assert.deepEqual(spec.location, { x: 30, y: 40 });
  assert.deepEqual(spec.buttons, { kind: 'yesNoCancel', yes: 'Go', no: 'Stop' });
  // Dialog.addImage of a URL is network access; of an open image, the image itself
  let bad = await t.run('Dialog.create("D"); Dialog.addImage("https://example.org/a.png");');
  assert.equal(bad.result.error.message, 'Macros cannot use the network.');
  okRun(await t.run('newImage("pic", "8-bit black", 4, 4, 1); Dialog.create("D"); Dialog.addImage("pic"); Dialog.show();'));
  assert.ok(seen['dialog.show'].pop().fields[0].src.docId !== undefined, 'an open image is sent by docId');
  // setLut beyond 256 entries: a translated refusal (the jar throws ArrayIndexOutOfBoundsException)
  bad = await t.run('newImage("l", "8-bit black", 4, 4, 1); a = newArray(300); setLut(a, a, a);', { texts: { 'err.macLutSize': 'LUT {n}' } });
  assert.equal(bad.result.error.message, 'LUT 300');
  // the per-column decimals record travels with the table (results-save-per-column-residual)
  w0 = t.page.writes.length;
  okRun(await t.run('Table.create("T"); for (i = 0; i < 30; i++) Table.set("v", i, i); Table.set("v", 29, 2.5); Table.update;'));
  const tr = t.page.writes.slice(w0).filter((x) => x[0] === 'table.replace' && x[1].name === 'T').pop();
  assert.deepEqual(J(tr[1].table.dec), { v: true }, 'dec carried in table.replace');
  t.close();
}

console.log(r.passed + ' passed, ' + r.failed.length + ' failed, ' + r.skipped.length + ' accepted deviations');
if (r.failed.length) process.exit(1);
console.log('test_ij_macro_builtins2: ok');
