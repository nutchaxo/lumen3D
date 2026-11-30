// volume-viewer.js is not vm-loadable (THREE / DOM at load), so the self-contained
// helpers are cut out of the source and run alone, and the call sites are asserted
// structurally.
//   slice-stack request rate bucket + early abort
//   _umBox shape check of the stabilisation boxes
//   camera distance clamp, channel parameter coercion, listener fan-out isolation
//
// Run: node tests/js/test_audit_f27_viewer_guards.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const s = readFileSync(path.join(ROOT, 'js/viewers/volume-viewer.js'), 'utf8').replace(/\r\n/g, '\n');

function cut(startMarker, endMarker) {
  const a = s.indexOf(startMarker);
  assert.ok(a >= 0, `marker not found: ${startMarker}`);
  const b = s.indexOf(endMarker, a);
  assert.ok(b > a, `end marker not found: ${endMarker}`);
  return s.slice(a, b);
}

// ── Slice request rate bucket ──────────────────────────────────────────────
{
  const code = cut('const SLICE_RATE_CAPACITY', 'const CAMERA_Z_MIN');
  const make = new Function(`${code}; return { _sliceRate, SLICE_RATE_PER_SECOND, SLICE_RATE_CAPACITY };`);
  const { _sliceRate, SLICE_RATE_CAPACITY } = make();
  const t0 = Date.now();
  const stamps = [];
  await Promise.all(Array.from({ length: SLICE_RATE_CAPACITY + 12 }, () => _sliceRate.take().then(() => stamps.push(Date.now() - t0))));
  // The burst allowance is the capacity; the rest is spread at ~20 / s.
  assert.ok(stamps.filter((t) => t < 100).length <= SLICE_RATE_CAPACITY + 2, 'no burst beyond the bucket capacity');
  assert.ok(Math.max(...stamps) >= 400, '12 further requests take at least ~0.5 s');
}
assert.ok(/failStreak >= failLimit\) \{ abandoned = true; throw new Error\('slice load abandoned'\); \}/.test(s), 'slice load stops after a run of failures');
assert.ok(/const failLimit = SLICE_FAIL_STREAK_LIMIT \* channelCount;/.test(s) && /const failLimit = SLICE_FAIL_STREAK_LIMIT \* Math\.min\(channels \|\| 1, 4\);/.test(s), 'the failure limit is counted in slices, not files');
assert.ok(/abandoned\s*\? _t\('viewer\.qSlicesUnavailable'/.test(s), 'an abandoned load is reported as unavailable, not as a partial volume');
assert.ok(/await _sliceRate\.take\(\);/.test(s) && /_sliceRate\.take\(\)\s*\.then\(\(\) => fetch\(url\)\)/.test(s), 'every slice fetch takes a token');

// ── _umBox ─────────────────────────────────────────────────────────────────
{
  class V3 { constructor() { this.x = 0; this.y = 0; this.z = 0; } fromArray(a) { [this.x, this.y, this.z] = a; return this; } }
  const code = cut('function _umBox(b)', '/** Declare the acquisition box');
  const umBox = new Function('THREE', `${code}; return _umBox;`)({ Vector3: V3 });
  assert.equal(umBox({ min: [0, 0, 0] }), null);
  assert.equal(umBox({}), null);
  assert.equal(umBox(null), null);
  assert.equal(umBox({ min: [0, 0, 0], max: [1, 'x', 1] }), null);
  assert.equal(umBox({ min: [0, 0, 0], max: [1, 1, 0] }), null);
  const ok = umBox({ min: [0, 1, 2], max: [3, 4, 5] });
  assert.deepEqual([ok.max.x, ok.min.z], [3, 2]);
}
assert.ok(/display = _umBox\(displayBoxUm\)/.test(s) && /const acq = _umBox\(extentUm\)/.test(s), 'setStabilizationSpace validates both boxes');

// ── Camera distance clamp ──────────────────────────────────────────────────
assert.ok(/camera\.position\.z = Math\.max\(CAMERA_Z_MIN, Math\.min\(CAMERA_Z_MAX, state\.cameraZ\)\)/.test(s), 'setCameraState clamps cameraZ');

// ── Channel parameters ─────────────────────────────────────────────────────
assert.ok(/if \(!material\?\.uniforms\) return;/.test(s), 'updateChannel needs a material');
assert.ok(/const vGamma = finiteParam\('gamma', 0\.18, 5\.5\)/.test(s), 'updateChannel coerces gamma');

// ── Listener fan-out ───────────────────────────────────────────────────────
{
  const code = cut('function _fanOut(', 'function _notifyPlaneChange');
  const fanOut = new Function(`${code}; return _fanOut;`)();
  const set = new Set();
  const seen = [];
  set.add(() => { throw new Error('boom'); });
  set.add((p) => seen.push(p));
  const origError = console.error;
  console.error = () => {};
  try { fanOut(set, 7, 'test'); } finally { console.error = origError; }
  assert.deepEqual(seen, [7], 'a throwing listener does not stop the next one');
}
assert.ok(/_fanOut\(_cameraListeners, state, 'camera'\)/.test(s) && /_fanOut\(_planeSpecListeners/.test(s), 'notifiers use the fan-out');

console.log('ok');
