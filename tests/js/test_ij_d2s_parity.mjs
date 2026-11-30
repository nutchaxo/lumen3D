// IJ.d2s parity (FINISH.md §7.1): the exact IJShared.d2s of ij-proc-shared.js, and every copy that delegates to it (IJOv.d2s of
// ij-proc-ov.js, IJViewPure.d2s of ij-view.js), against the real output of ij-1.54p.jar on 1 599 doubles × places 0..9 and -1..-9
// (tests/fixtures/ij-macro/d2s-golden.json, OverlayGolden.java d2s through tools/ij_fixtures/macro/run_gfx.sh).
// The jar's rules, all exercised by the vector: java.text.DecimalFormat rounds FloatingDecimal's digit text (not the binary value),
// HALF_UP at 0 places, HALF_EVEN elsewhere, a negative that rounds to zero keeps its sign, an integer below 2^63 goes through
// FloatingDecimal's long path, Double.MIN_VALUE is 4.9E-324, Float.MAX_VALUE is "3.4e38".
// IJMacroOptions.d2s (ij-macro-cmds.js) delegates and is asserted; IJAna.d2s is ResultsTable.d2s, another function: the lead
// keeps its own rules (FINISH.md §1 d2s-gaps).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'd2s-golden.json'), 'utf8'));
const PLACES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, -1, -2, -3, -4, -5, -6, -7, -8, -9];

function context(files) {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout });
  ctx.self = ctx;
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8') + '\n;this.__view = typeof IJViewPure !== "undefined" ? IJViewPure : undefined;', ctx, { filename: f });
  return ctx;
}
const dv = new DataView(new ArrayBuffer(8));
const cases = golden.cases.map(([hex, outs]) => { dv.setBigUint64(0, BigInt('0x' + hex)); return { x: dv.getFloat64(0), outs }; });
assert.ok(cases.length > 1500, 'the vector holds the jar values');

function compare(name, fn, places) {
  const bad = [];
  for (const { x, outs } of cases) {
    for (let i = 0; i < PLACES.length; i++) {
      const p = PLACES[i];
      if (places && !places.includes(p)) continue;
      const got = fn(x, p);
      if (got !== outs[i]) bad.push(`${name}(${Object.is(x, -0) ? '-0' : x}, ${p}) = ${got}, jar ${outs[i]}`);
    }
  }
  return bad;
}

const shared = context(['ij-core.js', 'ij-proc-shared.js', 'ij-proc-ov.js', 'ij-view.js']);
assert.equal(typeof shared.IJShared.d2s, 'function', 'IJShared.d2s is exported');
let bad = compare('IJShared.d2s', (x, p) => shared.IJShared.d2s(x, p));
assert.deepEqual(bad.slice(0, 10), [], `IJShared.d2s differs from the jar in ${bad.length} cases`);
bad = compare('IJOv.d2s', (x, p) => shared.IJOv.d2s(x, p));
assert.deepEqual(bad.slice(0, 10), [], `IJOv.d2s differs from the jar in ${bad.length} cases`);
bad = compare('IJViewPure.d2s', (x, p) => shared.__view.d2s(x, p), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
assert.deepEqual(bad.slice(0, 10), [], `IJViewPure.d2s (with IJShared on the page) differs from the jar in ${bad.length} cases`);

// a few named values the reviews quoted (REVIEW-extras F5)
const d = shared.IJShared.d2s;
assert.equal(d(2.5, 0), '3');
assert.equal(d(-0.0, 2), '-0.00');
assert.equal(d(-0.0001, 2), '-0.00');
assert.equal(d(0.125, 2), '0.12');
assert.equal(d(1.005, 2), '1.00');
assert.equal(d(0.00005, 4), '0.0000');
assert.equal(d(Math.pow(2, 60), 0), '1152921504606846980');
assert.equal(d(3.4028234663852886e38, 3), '3.4e38');
assert.equal(d(1.5e-5, -9), '1.500000000E-5');
assert.equal(d(12.3, 12), '12.300000000', 'at most 9 places');

// IJMacroOptions.d2s (ij-macro-cmds.js, what the Recorder writes) delegates to IJShared.d2s when ij-proc-shared.js is loaded (page and worker)
const others = context(['ij-core.js', 'ij-proc-shared.js', 'ij-macro-cmds.js']);
assert.ok(others.IJMacroOptions && typeof others.IJMacroOptions.d2s === 'function', 'IJMacroOptions.d2s');
{
  const b = compare('IJMacroOptions.d2s', (x, p) => others.IJMacroOptions.d2s(x, p), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(b.length, 0, 'IJMacroOptions.d2s = the jar' + (b.length ? ': ' + b[0] : ''));
}
console.log('test_ij_d2s_parity: ok (' + cases.length * PLACES.length + ' jar values)');
