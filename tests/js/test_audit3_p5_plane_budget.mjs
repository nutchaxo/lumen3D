// _planeNativeBackend sizes the plane texture before creating it and budgets it with
// room.planeBudget (a plane lives beside the atlases), else atlasBudget minus the live atlases.
// Run: node tests/js/test_audit3_p5_plane_budget.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';

const src = readFileSync(path.join(ROOT, 'js/pages/viewer.js'), 'utf8').replace(/\r\n/g, '\n');
const m = src.match(/\n  function _planeNativeBackend\([^\n]*\) \{\n[\s\S]*?\n  \}\n/);
assert.ok(m, '_planeNativeBackend defined');

function run(room, { hasReserve = true, plan = { axis: 'z', layers: 3 } } = {}) {
  const seen = {};
  const VolumeViewer = {
    getGpuBudget: () => ({ bytes: 1000 }),
    ...(hasReserve ? { reserveGpuFor: (b) => { seen.asked = b; return room; } } : {})
  };
  const VolumeSlicer = { createPlaneVolume: (o) => { seen.budget = o.budgetBytes; throw new Error('stop'); } };
  const SVRManager = { liveAtlasBytes: () => 100 };
  const fn = new Function('VolumeViewer', 'VolumeSlicer', 'SVRManager', `${m[0]}\nreturn _planeNativeBackend;`)(VolumeViewer, VolumeSlicer, SVRManager);
  assert.throws(() => fn(plan, { x: 10, y: 20, z: 30 }, 1), /stop/);
  return seen;
}

let r = run({ planeBudget: 700, atlasBudget: 900 });
assert.equal(r.asked, 10 * 20 * 3 * 4, 'axis z: x*y*layers*4');
assert.equal(r.budget, 700, 'planeBudget used');
assert.equal(run({ planeBudget: 700 }, { plan: { axis: 'y', layers: 0 } }).asked, 10 * 30 * 4, 'axis y, layers floor at 1');
assert.equal(run({ planeBudget: 700 }, { plan: { axis: 'x', layers: 2 } }).asked, 20 * 30 * 2 * 4, 'axis x');
assert.equal(run({ atlasBudget: 900 }).budget, 800, 'no planeBudget: atlasBudget - live atlases');
assert.equal(run(null, { hasReserve: false }).budget, 900, 'no reserveGpuFor: getGpuBudget - live atlases');
console.log('plane native budget: OK');
