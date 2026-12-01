// Pins the Compare page's quality re-planning, Studio fallback, retry restore and
// workspace sanitising (source-level: compare.js needs a full browser to run).
//
// Run: node tests/js/test_audit_f25_compare_source.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const src = readFileSync(path.join(ROOT, 'js/pages/compare.js'), 'utf8');
const fn = (name) => {
  const i = src.indexOf(`function ${name}(`);
  assert.ok(i >= 0, name);
  const j = src.slice(i).search(/\r?\n  \}\r?\n/) + i;
  return src.slice(i, j) + ' }';
};

assert.match(fn('_finishQuality'), /_scheduleQuality\(\);\s*}$/, 'a settled panel re-plans every target');
assert.match(fn('_onQualityStatus'), /data\.requested !== busy/, 'a stale reply is not the current answer');
assert.match(fn('_onQualityStatus'), /qualitySuperseded/, 'repeated supersede does not loop');
assert.match(fn('_retryPanel'), /pendingState = panel\.restoreState/, 'retry re-applies the saved state');
assert.match(src, /Math\.sqrt\(MAX_CANVAS_AREA/, 'composite is clamped by area');
const open = fn('_composeAndOpenCompareStudio');
assert.ok(open.indexOf("classList.add('hidden')") > open.indexOf("getContext('2d')"), 'layout hidden after composing');

// _cleanLayoutWeights, executed.
const ctx = vm.createContext({});
vm.runInContext(fn('_cleanLayoutWeights') + ';globalThis.f=_cleanLayoutWeights', ctx);
const f = ctx.f;
assert.deepEqual(JSON.parse(JSON.stringify(f({ columns: 'abc', rows: {}, c: [1, -2, 'x', 3] }))), { c: [1, 1, 1, 3] });
assert.deepEqual(JSON.parse(JSON.stringify(f({ c: [1, 'x', 2] }))), { c: [1, 1, 2] }, 'an invalid weight keeps its position');
assert.deepEqual(JSON.parse(JSON.stringify(f('x'))), {});
assert.deepEqual(JSON.parse(JSON.stringify(f(null))), {});
console.log('ok');
