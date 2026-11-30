// Pins the Compare page's panel bookkeeping (source-level: compare.js needs a browser).
//
// Run: node tests/js/test_audit_f25_compare_lifecycle.mjs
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

assert.ok(!src.includes('_sampleCanvasNonzero'), 'a capture that exists is drawn, however sparse');

// _settleInitial, executed: once per panel, only when the last one settles.
let rebaselines = 0;
const ctx = vm.createContext({ UrlState: { rebaseline: () => { rebaselines++; } } });
vm.runInContext(`let _initialPending = 2, _restoredFromUrl = false;\n${fn('_settleInitial')};
globalThis.settle = _settleInitial;`, ctx);
const a = { initial: true }, b = { initial: true }, late = {};
ctx.settle(a); ctx.settle(a);
assert.equal(rebaselines, 0, 'one panel still pending');
ctx.settle(late);
assert.equal(rebaselines, 0, 'a panel not from the URL never counts');
ctx.settle(b);
assert.equal(rebaselines, 1);
ctx.settle(b); ctx.settle(a);
assert.equal(rebaselines, 1, 'a retry never settles again');

for (const name of ['_onPanelReady', '_onPanelError', '_removePanel', '_waitForPanelReady']) {
  assert.match(fn(name), /_settleInitial\(panel\)/, `${name} settles the panel`);
}
assert.match(fn('_onPanelError'), /_postResources\(\);\s*_scheduleQuality\(\)/, 'a failure re-divides the machine');
assert.match(fn('_retryPanel'), /_postResources\(\)/, 'a retry gives room back first');
for (const name of ['_volumePanelCount', '_countTarget', '_budgetPlan', '_postResources']) {
  assert.match(fn(name), /_livePanels\(\)/, `${name} ignores failed panels`);
}
assert.match(fn('_applyWorkspaceState'), /\['auto', 'columns', 'rows', 'grid'\]\.includes\(compareState\.layoutMode\)/);
console.log('ok');
