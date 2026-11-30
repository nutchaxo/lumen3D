// run() option strings as ImageJ 1.54p reads them (DOCS/studio-advanced/macros/FINISH.md, package PC): the plugins' legacy macro rewrites
// (GaussianBlur radius=, UnsharpMask gaussian=, MaximumFinder noise= + old strict, ParticleAnalyzer minimum=/maximum= and show=[Overlay Outlines],
// Analyzer circularity/slice, RGBStackMerge red=…, BackgroundSubtracter white, Thresholder slice, StackLabeler interval=0 / slice=, SubstackMaker
// frames=, Rotator interpolate / default None / fill, Scaler fill, CanvasResizer zero, Resizer constrain + height), the conditional fields of a
// calibrated or thresholded image (pixel, scaled, above, process, slice_count), Selection's redirects and the aliases. Every case of
// tests/fixtures/ij-macro/legacy-options/<group>/<case>.ijm runs through the real page + worker + run() bridge in the Node harness and its Log
// (and macro error) must equal what the jar printed (tests/fixtures/ij-macro/legacy-options-golden.json, tools/ij_fixtures/macro/run_options.sh).
//
// Run: node tests/js/test_ij_macro_options_legacy.mjs [substring of a case id]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';
import { boot, DIR, MACRO_FILES } from './ij_harness.mjs';

for (const f of MACRO_FILES) {
  if (!fs.existsSync(path.join(DIR, f))) { console.log('SKIP test_ij_macro_options_legacy: ' + f + ' is absent'); process.exit(0); }
}
const FIX = path.join(ROOT, 'tests', 'fixtures', 'ij-macro');
const GOLDEN = JSON.parse(fs.readFileSync(path.join(FIX, 'legacy-options-golden.json'), 'utf8'));
const CORPUS = path.join(FIX, 'legacy-options');

// Cases whose run needs a change in a file this package does not own (FINISH.md §9): checked when the change has landed, reported otherwise.
//   legacy/sel-redirect: ij-app.js runMacroCommand must pass the options to IJMacroCmds.resolve(name, options) (Selection.java's redirects).
const PENDING = {
  'legacy/sel-redirect': 'PE: ij-app.js runMacroCommand passes the options to IJMacroCmds.resolve(name, options) (Selection.java redirects)',
  'stk/swap': 'PA: ij-proc-macro.js Stack.swap → op stkSwap',
  'edit/line-width': 'PE: ij-app.js command optLineWidth applies line= to the next line selection',
  'edit/fresh-start': 'PE: ij-app.js command optFreshStart',
  'edit/tool-options': 'PE/PA: Roi Defaults… (optRoiDefaults, ij-cmds-edit.js) read by Roi.getDefaultColor / new selections',
  'edit/selprops': 'PA: getValue("selection.width") / Roi.getStrokeColor read roi.strokeWidth / roi.stroke of an area selection',
  'cal/coordinates': 'PE / PA: the calibration origin (xOrigin / yOrigin / invertY) in measurements, toScaled, getPixelSize',
  'cal/properties-origin': 'PE / PA: the calibration origin and Invert Y in measurements and toScaled',
  'cal/setscale-global': 'PE: a new image takes the global calibration (setting geom.globalCalibration)',
  'cal/calibrate': 'PE: api.valueCalibration (FINISH.md §6.3)',
  'cal/stkstats': 'PA: String.getResultsHeadings starts with the row-number column " \t" as the jar',
  'legacy/setmeas-words': 'PA: String.getResultsHeadings starts with the row-number column " \t" as the jar',
  'legacy/fm-noise': 'PA: point selections are stored at pixel centres (x + 0.5): makePoint / getSelectionCoordinates convert (jar: integers)',
  'legacy/fm-above': 'PA: point selections are stored at pixel centres (x + 0.5): makePoint / getSelectionCoordinates convert (jar: integers)',
  'legacy/ap-legacy': 'PB: Overlay.size (ij-macro-gfx.js)',
  'legacy/label-interval0': 'PB: Overlay.size (ij-macro-gfx.js)',
  'legacy/merge-red': 'PE: images of a batch-mode macro listed in api.state().docs while a macro command runs (WindowManager lists them)',
  'legacy/merge-one': 'PE: images of a batch-mode macro listed in api.state().docs while a macro command runs',
  'legacy/merge-one-rgb': 'PE: images of a batch-mode macro listed in api.state().docs while a macro command runs',
  'legacy/merge-none': 'PE: images of a batch-mode macro listed in api.state().docs while a macro command runs'
};
// Known differences from the jar that stay (each with its reason)
const KNOWN = {};

const only = process.argv[2] || '';
const ids = Object.keys(GOLDEN).filter((id) => id.includes(only)).sort();
const norm = (s) => String(s).replace(/\r\n/g, '\n');

let passed = 0;
const failures = [], pending = [];
for (const id of ids) {
  const src = fs.readFileSync(path.join(CORPUS, id + '.ijm'), 'utf8');
  const want = GOLDEN[id];
  const t = await boot({ channels: 1, immediateMessages: true });
  await t.open();
  // the jar starts with no image: the Studio's figure is closed first (nImages, Window lists and image choices see the case's images only)
  const api = t.api('edit');
  for (const d of await t.docs()) { t.script.nextAsk = 'discard'; try { await api.closeDoc(d.docId); } catch (_) { /* gone */ } t.script.nextAsk = null; }
  let r;
  try { r = await t.runMacro(src); } catch (err) { r = { ok: false, error: { message: 'THREW ' + (err && err.message) } }; }
  const log = Array.from(t.macroLog()).map(norm);
  t.close();
  // the jar's ImageJ messages written outside the Log ("error: …"): the Studio reports IJ.error of a command as the macro error
  const wantLog = want.log.filter((l) => !/^(error|showMessage|errorDialog): /.test(l));
  const wantErr = want.error ? norm(want.error.message) : (want.log.find((l) => /^error: /.test(l)) || '').replace(/^error: /, '') || null;
  const gotErr = r && r.ok === false && r.error ? norm(r.error.message || r.error.dialogText || '') : null;
  const problems = [];
  if (JSON.stringify(log) !== JSON.stringify(wantLog)) problems.push('log ' + JSON.stringify(log) + ' vs jar ' + JSON.stringify(wantLog));
  if ((wantErr || null) !== (gotErr || null)) problems.push('error ' + JSON.stringify(gotErr) + ' vs jar ' + JSON.stringify(wantErr));
  if (!problems.length) { passed++; continue; }
  if (KNOWN[id]) { console.log('  known ' + id + ': ' + KNOWN[id]); continue; }
  if (PENDING[id]) { pending.push(id + ' (needs ' + PENDING[id] + '): ' + problems.join('; ')); continue; }
  failures.push(id + ': ' + problems.join('; '));
}
for (const p of pending) console.log('  pending ' + p);
if (failures.length) { console.error(failures.join('\n')); assert.fail(failures.length + ' of ' + ids.length + ' option cases differ from ImageJ 1.54p'); }
console.log('ok: ' + passed + ' of ' + ids.length + ' option cases equal ImageJ 1.54p' + (pending.length ? ', ' + pending.length + ' pending another package' : ''));
process.exit(0);
