// Coverage of the ImageJ 1.54p macro built-ins by the Advanced Studio runtime (FINISH.md package PA, PLAN.md §9.1):
//   • every id of the five MacroConstants tables has a built-in once the runtime and the worker-only extension files are installed
//     (IJMacro.coverage().missing = PENDING_IDS only);
//   • every member of every namespace of Functions.java (tests/fixtures/ij-macro/functions-members.json: the name.equals /
//     name.startsWith strings of doStack, doRoi, doTable, doRoiManager, doProperty, doImage, doColor, doDialog, doList, doArray, doString,
//     doMath, doFile, doIJ, doExt, doPlot, fit, overlay) is known to the runtime: a probe `Ns.member` never ends with the namespace's
//     "Unrecognized …" / "not available in the browser" text, except PENDING_MEMBERS;
//   • IJMacroRuntime.builtinStatus(): the refused names are defined built-ins, every adapted name is a built-in or a member that exists.
//
// Run: node tests/js/test_ij_macro_coverage.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';
import { rt, okRun } from './ij_macro_rt_support.mjs';

// ids with no built-in yet: another package's namespace, or no implementation in the jar either
const PENDING_IDS = {
  'str:charAt': 'ImageJ 1.54p has no case for CHARAT in Functions (MacroConstants only): the jar has no charAt() either'
};
const PENDING_NS = {};
// members the jar itself cannot reach (the token is not a WORD for that namespace)
const JAR_UNREACHABLE = { 'List.reset': 'reset is a predefined function token: doList answers "Function name expected" in the jar too' };

const t = await rt({ packages: ['multi', 'geom', 'roi', 'ana', 'sel', 'io', 'stk'], pre: ['ij-macro-params.js', 'ij-macro-math.js', 'ij-macro-io.js', 'ij-macro-gfx.js'] });
t.page.answers['view.geometry'] = () => ({});
t.page.answers['image.info'] = () => ({ text: '' });
okRun(await t.run('newImage("c", "8-bit black", 4, 4, 2); makeRectangle(0, 0, 2, 2); roiManager("add");'), 'setup');

// ---------------------------------------------------------------- the five tables
const cov = vm.runInContext('IJMacro.coverage()', t.W);
const missing = Array.from(cov.missing).filter((n) => !Object.prototype.hasOwnProperty.call(PENDING_IDS, n));
assert.deepEqual(missing, [], 'built-ins absent from the runtime');
for (const n of Object.keys(PENDING_IDS)) if (cov.implemented.indexOf(n) >= 0) console.log('NOTE ' + n + ' is implemented now: drop it from PENDING_IDS');

// ---------------------------------------------------------------- every namespace member of Functions.java
const NS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'functions-members.json'), 'utf8')).namespaces;
const absent = [], pendingAbsent = [];
const ABSENT_RX = /^Unrecognized (?!command)|not available in the browser|^Function name expected/;
for (const [ns, names] of Object.entries(NS)) {
  let pendingNs = false;
  if (PENDING_NS[ns]) {
    const r = await t.run('x = ' + ns + '.' + names[0] + ';');
    if (r.result.error && /^Function not available in the browser/.test(r.result.error.message)) continue;
    pendingNs = true;   // the owner's file defines it now: its members are probed and reported, not failed
  }
  for (const n0 of names) {
    const key = ns + '.' + n0;
    if (JAR_UNREACHABLE[key]) continue;
    const n = n0.endsWith('*') ? n0.slice(0, -1) + 'Probe' : n0;
    const r = await t.run('x = ' + ns + '.' + n + ';');
    const e = r.result && r.result.error ? r.result.error.message : '';
    if (ABSENT_RX.test(e)) (pendingNs ? pendingAbsent : absent).push(key + ' (' + e.split('\n')[0] + ')');
  }
}
if (pendingAbsent.length) console.log('NOTE members of a pending namespace not answered yet: ' + pendingAbsent.join(', '));
assert.deepEqual(absent, [], 'namespace members the runtime does not know');

// ---------------------------------------------------------------- the status table
const st = t.W.IJMacroRuntime.builtinStatus();
const known = new Set(cov.implemented);
for (const n of st.refused) assert.ok(known.has(n) || /^(do|num|str|arr|variable):/.test(n), 'refused name ' + n);
for (const n of Object.keys(st.adapted)) {
  if (/^(do|num|str|arr|variable):/.test(n)) assert.ok(known.has(n), 'adapted built-in ' + n + ' exists');
  else { const [ns, m] = n.split('.'); assert.ok(NS[ns] && (NS[ns].indexOf(m) >= 0 || NS[ns].some((x) => x.endsWith('*') && m.startsWith(x.slice(0, -1)))), 'adapted member ' + n + ' is a Functions.java member'); }
  assert.ok(typeof st.adapted[n] === 'string' && st.adapted[n].length > 10, 'adapted ' + n + ' says how');
}
assert.ok(st.refused.indexOf('do:makeText') >= 0, 'refusals are recorded by defRefused');
t.close();
console.log('pending (other packages / not in the jar): ' + Object.keys(PENDING_IDS).join(', '));
console.log('test_ij_macro_coverage: ok (' + cov.implemented.length + ' built-ins, ' + Object.values(NS).reduce((a, b) => a + b.length, 0) + ' namespace members)');
