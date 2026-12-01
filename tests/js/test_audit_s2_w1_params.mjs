// S13b-3: a decimals count outside 0..100 must not reach Number.toFixed; S13b-1: scanMacros/installPlan on very long comment runs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { loadModule, ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js/modules/studio/advanced-studio');
const ctx = { console };
ctx.self = ctx;
vm.createContext(ctx);
for (const f of ['ij-proc-shared.js', 'ij-view.js', 'ij-macro-cmds.js']) {
  vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8') + '\n;globalThis.__X__ = {};', ctx, { filename: f });
}
const S = vm.runInContext('IJShared', ctx);
const V = vm.runInContext('IJViewPure', ctx);
const O = ctx.IJMacroOptions;

assert.doesNotThrow(() => V.formatNumber(1, 150));
assert.equal(V.formatNumber(1, 150), (1).toFixed(100));
assert.equal(V.formatNumber(1e-5, -3), S.d2s(1e-5, -3));
assert.equal(V.formatNumber(1e-5, -3), '1.000E-5');
assert.equal(V.formatNumber(1.5, 2), '1.50');

for (const decimals of [150, -3]) {
  const spec = { fields: [{ id: 'x', type: 'number', value: 2, decimals, ijKey: 'x' }] };
  assert.doesNotThrow(() => O.build({ x: 1e-5 }, { keys: { x: 'x' } }, spec));
}

const P = loadModule('js/modules/studio/advanced-studio/ij-macro-params.js', 'IJMacroParams');
const long = '#@ double x(style="format:0.' + '0'.repeat(120) + '")\n';
const spec = P.dialogSpec(P.parse(long + '#@ double y(style="format:0.00")'), {});
const nums = spec.fields.filter((f) => f.type === 'number' || f.type === 'slider');
assert.equal(nums[0].decimals, 100);
assert.equal(nums[1].decimals, 2);

const text = '//c\n'.repeat(20000) + '/* c */\n'.repeat(20000) + 'macro "a" {}';
const found = P.scanMacros(text);
assert.equal(found.length, 1);
assert.equal(found[0].name, 'a');
assert.equal(found[0].line, 40001);
assert.doesNotThrow(() => P.installPlan(text));
console.log('ok');
