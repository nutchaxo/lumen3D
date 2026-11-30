// roiManager(cmd) and RoiManager.* of the Advanced Studio macros (FINISH.md §3.1, package PA) against ImageJ 1.54p:
//   • tests/fixtures/ij-macro/roi/manager/*.ijm through the REAL worker runtime = what the jar printed (roi-golden.json): AND /
//     Combine / OR / XOR (the resulting selection), Split, Fill / Draw / Add & Draw (the pixels), Remove Slice Info, group / name /
//     position selection, translate / scale / rotate / delete, an unknown command;
//   • the rm.action contract with a scripted page: the page-only actions (label, list, multi plot, multi crop, interpolate rois,
//     associate, centered) reach the page with { docId, cmd (lower case), indices, arg }, an { ok:false, text } reply stops the macro
//     with that text, debug / enable interrupts never reach the page, multiCrop saves the images the page made into a granted folder;
//   • the Recorder round trip: the lines of recorder-golden.json (Wand, AND, Combine, Fill, Channels) replayed on their setups;
//   • one macro = one undo step is the engine's macroGroup (Fill / Draw only write the working copies of the run).
//
// Run: node tests/js/test_ij_macro_roimanager_cmds.mjs [filter]
import assert from 'node:assert/strict';
import { rt, runGoldenSuite, okRun } from './ij_macro_rt_support.mjs';

const only = process.argv[2] || null;
const PKGS = ['multi', 'geom', 'roi', 'ana', 'sel', 'io'];
const r = await runGoldenSuite('roi', 'roi-golden.json', { only: only || 'manager/', rt: { packages: PKGS } });
for (const f of r.failed) console.log('FAIL ' + f.key + '\n   ' + f.why.join('\n   '));

// ---------------------------------------------------------------- rm.action
{
  const t = await rt({ packages: PKGS });
  const seen = [];
  t.page.answers['rm.action'] = (a) => { seen.push(JSON.parse(JSON.stringify(a))); return a.cmd === 'label' && a.arg === 'fail' ? { ok: false, text: 'The ROI Manager says no' } : { ok: true }; };
  const pre = 'newImage("m","8-bit black",30,30,1); makeRectangle(1,1,4,4); roiManager("add"); makeOval(10,10,5,5); roiManager("add");\n';
  okRun(await t.run(pre + 'roiManager("select", newArray(0,1)); roiManager("Multi Plot"); roiManager("LIST"); roiManager("debug"); roiManager("Enable Interrupts");\n' +
    'roiManager("Interpolate ROIs"); roiManager("Associate", "true"); roiManager("Centered", "false"); roiManager("label");'));
  assert.deepEqual(seen.map((x) => x.cmd), ['multi plot', 'list', 'interpolate rois', 'associate', 'centered', 'label'], 'page-only actions, lower case, debug / enable interrupts stay in the worker');
  assert.deepEqual(seen[0].indices, [0, 1], 'the selected entries go with the action');
  assert.equal(seen[3].arg, 'true');
  assert.ok(seen[0].docId !== null && seen[0].docId !== undefined, 'the current image goes with the action');
  const bad = await t.run(pre + 'roiManager("label", "fail"); print("after");');
  assert.equal(bad.result.error.message, 'The ROI Manager says no', 'an ok:false reply is the macro error');
  assert.deepEqual(bad.log, [], 'the macro stopped there');
  // RoiManager.setGroup is worker-side: the entries keep `group` in rm.set (§3.1)
  okRun(await t.run(pre + 'RoiManager.select(1); RoiManager.setGroup(7);'));
  const set = t.page.writes.filter((w) => w[0] === 'rm.set').pop();
  assert.equal(set[1].list[1].roi.group, 7, 'group kept on the entry roi');
  t.close();
}

// ---------------------------------------------------------------- Recorder round trip: the lines the jar recorded run again
// tests/fixtures/ij-macro/recorder-golden.json holds what ImageJ's Recorder wrote for a Wand click, the ROI Manager's AND / Combine /
// Fill and the Channels tool; each is replayed on its setup (rebuilt as macro code) and must run and give ImageJ's selection / pixels.
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { ROOT } = await import('./harness.mjs');
  const rec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'recorder-golden.json'), 'utf8')).cases;
  const t = await rt({ packages: PKGS });
  const setupOf = (c) => {
    const im = c.setup.images[0];
    let s = 'roiManager("reset"); newImage("' + im.title + '", "' + im.bitDepth + '-bit black", ' + im.width + ', ' + im.height + ', ' + im.c + ', ' + im.z + ', ' + im.t + ');\n';
    if (im.fill === 'squares') s += 'setColor(200); fillRect(40, 30, 60, 50); setColor(120); fillRect(120, 60, 40, 40);\n';
    if (im.fill === 'ramp' && im.bitDepth === 8) s += 'for (y = 0; y < getHeight(); y++) for (x = 0; x < getWidth(); x++) setPixel(x, y, (x + 2*y) & 255);\n';
    for (const p of c.setup.prep || []) {
      if (p.do === 'rmAddRois') for (const r of p.rois) s += (r.type === 'oval' ? 'makeOval(' : 'makeRectangle(') + [r.x, r.y, r.width, r.height].join(', ') + '); roiManager("add");\n';
      if (p.do === 'rm' && p.op === 'Select') s += 'roiManager("select", newArray(' + p.indices.join(', ') + '));\n';
    }
    return s;
  };
  const replay = async (key, check) => {
    const c = rec[key];
    const src = setupOf(c) + c.text + check;
    const r = await t.run(src);
    return okRun(r, 'replay ' + key);
  };
  assert.deepEqual(await replay('wand-8-tol0', 'getSelectionBounds(x, y, w, h); print(selectionType()+" "+getValue("Area")+" "+x+" "+y+" "+w+" "+h);'), ['4 3000 40 30 60 50']);
  assert.deepEqual(await replay('wand-4-tol10', 'print(selectionType()+" "+getValue("Area"));'), ['4 1600']);
  assert.deepEqual(await replay('rm-and', 'getSelectionBounds(x, y, w, h); print(getValue("Area")+" "+x+" "+y+" "+w+" "+h);'), ['900 60 50 30 30']);
  const or = await replay('rm-or', 'print(selectionType()+" "+getValue("Area"));');
  assert.equal(or[0].split(' ')[0], '9', 'Combine of two disjoint selections is a composite');
  assert.deepEqual(await replay('rm-fill', 'print(getPixel(21, 31)+" "+getPixel(135, 80)+" "+getPixel(5, 5));'), ['255 255 15']);
  assert.deepEqual(await replay('channels-mode', 'print(Property.get("CompositeProjection"));'), ['null']);
  t.close();
}
console.log(r.passed + ' passed, ' + r.failed.length + ' failed');
if (r.failed.length) process.exit(1);
console.log('test_ij_macro_roimanager_cmds: ok');
