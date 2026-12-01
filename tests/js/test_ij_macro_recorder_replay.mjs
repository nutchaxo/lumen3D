// Every line ImageJ's Recorder writes is runnable macro code: each case of tests/fixtures/ij-macro/recorder-golden.json (the real jar's Recorder
// text) is replayed through the whole Studio (tests/js/ij_harness.mjs: worker runtime → page → engine) on an image built like its setup, and
// must run without a macro error (FINISH.md PE recorder-replay-gap). The cases that cannot run anywhere are listed with ImageJ's own reason.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { boot } from './ij_harness.mjs';
import { ROOT } from './harness.mjs';

const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'recorder-golden.json'), 'utf8'));
// cases whose recorded text is not valid input for the jar either, or needs what a replay on the harness has not
const NOT_REPLAYABLE = {
  // the file cases name <dir>, the folder of the jar's capture: a granted folder of the Studio is another path
  dir: 'names the capture folder (<dir>)'
};

const shape = (r) => (r.type === 'oval' ? 'makeOval' : 'makeRectangle') + '(' + [r.x, r.y, r.width, r.height].join(', ') + ');';
function setupMacro(setup) {
  const out = ['close("*");', 'setBatchMode(false);'];
  const s = setup.settings || {};
  out.push('setOption("BlackBackground", ' + (s.blackBackground ? 'true' : 'false') + ');');
  if (Array.isArray(s.foreground)) out.push('setForegroundColor(' + s.foreground.join(', ') + ');');
  if (Array.isArray(s.background)) out.push('setBackgroundColor(' + s.background.join(', ') + ');');
  if (s.lineWidth) out.push('setLineWidth(' + s.lineWidth + ');');
  for (const im of setup.images || []) {
    const type = im.bitDepth === 24 ? 'RGB' : im.bitDepth + '-bit';
    const comp = im.c > 1 ? ' composite-mode' : '';
    out.push('newImage("' + im.title + '", "' + type + comp + ' black", ' + im.width + ', ' + im.height + ', ' + (im.c || 1) + ', ' + (im.z || 1) + ', ' + (im.t || 1) + ');');
    const k = im.bitDepth === 16 ? 100 : im.bitDepth === 32 ? 0.05 : 1;
    if (im.fill === 'ramp') {
      const code = im.bitDepth === 16 ? 'v=(150*x+37*y+5000*z)%65536' : im.bitDepth === 32 ? 'v=0.125*x-0.03125*y+z' : 'v=(x+2*y+30*z)%256';
      out.push('run("Macro...", "code=[' + code + ']' + ((im.z || 1) * (im.t || 1) * (im.c || 1) > 1 ? ' stack' : '') + '");');
    } else if (im.fill === 'squares') {
      out.push('setColor(' + 200 * k + '); fillRect(40, 30, 60, 50); setColor(' + 120 * k + '); fillRect(120, 60, 40, 40);');
    }
  }
  if (setup.current) out.push('selectImage("' + setup.current + '");');
  for (const p of setup.prep || []) {
    if (p.do === 'command') out.push('run("' + p.name + '");');
    else if (p.do === 'wandOptions') out.push('run("Wand Tool...", "tolerance=' + p.tolerance + ' mode=' + (p.connectivity === 4 ? '4-connected' : p.connectivity === 8 ? '8-connected' : 'Legacy') + '");');
    else if (p.do === 'openWindow' && p.title === 'ROI Manager') out.push('roiManager("reset");');
    else if (p.do === 'rmAddRois') {
      for (const r of p.rois || []) { out.push(shape(r)); out.push('roiManager("add");'); }
      out.push('run("Select None");');
    } else if (p.do === 'rm' && p.op === 'Select') out.push('roiManager("select", ' + (p.indices.length === 1 ? p.indices[0] : 'newArray(' + p.indices.join(',') + ')') + ');');
    else if (p.do === 'rm' && p.op === 'Show All') out.push('roiManager("show all");');
    else if (p.do === 'openWindow' && p.title === 'Channels') out.push('// Channels window');
    else if (p.do === 'channels' && p.op === 'mode') out.push('Stack.setDisplayMode("' + p.mode + '");');
    else if (p.do === 'setRoi') out.push(shape(p.roi));
    else if (p.do === 'calibrate') out.push('run("Properties...", "channels=1 slices=1 frames=1 pixel_width=' + p.pixelWidth + ' pixel_height=' + p.pixelHeight + ' voxel_depth=1 unit=' + p.unit + '");');
    else throw new Error('setup step ' + JSON.stringify(p) + ' is not replayed by this test');
  }
  return out.join('\n') + '\n';
}

const t = await boot({ channels: 1 });
await t.open();
const failures = [], skipped = [];
let ran = 0;
for (const id of Object.keys(G.cases)) {
  const c = G.cases[id];
  const text = String(c.text || '');
  if (!text.trim()) continue;
  if (text.indexOf('<dir>') >= 0) { skipped.push(id + ': ' + NOT_REPLAYABLE.dir); continue; }
  const res = await t.runMacro(setupMacro(c.setup || {}) + text);
  ran++;
  if (res && res.error) failures.push(id + ': ' + String(res.error.message || res.error.dialogText).split('\n')[0] + '  ⟵  ' + text.trim().split('\n').slice(0, 3).join(' | '));
}
for (const s of skipped) console.log('  not replayed: ' + s);
for (const f of failures) console.log('FAIL ' + f);
console.log('recorder replay: ' + (ran - failures.length) + ' of ' + ran + ' cases run (' + skipped.length + ' skipped)');
t.close();
assert.equal(failures.length, 0, 'every recorded text runs');
