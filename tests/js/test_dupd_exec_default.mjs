// Data updates tab: which executor a dataset gets by default (execOf). Since web 1.101.0 a PHP
// host can run m005 / m006 itself, one request at a time in PHP arithmetic: for a dataset with
// one of those steps the browser stays the default there, whatever the speed test (an m002
// block) says; the operator's own per-dataset choice still wins, and a Python server (or any
// other step) keeps the speed test's winner.
//
// Run: node tests/js/test_dupd_exec_default.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const src = readFileSync(path.join(ROOT, 'js/pages/admin/tab-dataset-updates.js'), 'utf8').replace(/\r\n/g, '\n');
function grab(name) {
  const m = new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}\\n`).exec(src);
  assert.ok(m, `${name} not found`);
  return m[0];
}

function execFor(ds, { backend, winner = null, pick = null }) {
  const sandbox = {
    _status: { server: { backend } },
    chainOf: (d) => d.chain,
    laneOf: () => null,
    dsExec: () => (pick ? { [ds.id]: pick } : {}),
    canUse: (x, d) => d.can.includes(x),
    recommended: () => winner,
  };
  vm.runInContext(grab('serverSlowFor') + grab('execOf') + ';globalThis.__x = execOf(__ds);',
    vm.createContext(Object.assign(sandbox, { __ds: ds })));
  return sandbox.__x;
}

const both = ['browser', 'server'];
const v4 = { id: '3d/a', chain: ['m005-matrix', 'm006-q30'], can: both };
const v5 = { id: '3d/b', chain: ['m006-q30'], can: both };
const v1 = { id: '3d/c', chain: ['m002-planes', 'm003-layer-mips'], can: both };

assert.equal(execFor(v4, { backend: 'php', winner: 'server' }), 'browser', 'PHP + m005: the browser, even when the server won the speed test');
assert.equal(execFor(v5, { backend: 'php', winner: 'server' }), 'browser', 'PHP + m006 alone: the browser');
assert.equal(execFor(v4, { backend: 'php' }), 'browser', 'no speed test: the browser');
assert.equal(execFor(v4, { backend: 'php', pick: 'server' }), 'server', "the operator's choice wins");
assert.equal(execFor({ ...v4, can: ['server'] }, { backend: 'php' }), 'server', 'a browser that cannot run it: the server');
assert.equal(execFor(v4, { backend: 'python', winner: 'server' }), 'server', 'a Python server keeps the speed test winner');
assert.equal(execFor(v1, { backend: 'php', winner: 'server' }), 'server', 'PHP + m002/m003 only: the speed test winner');

console.log('test_dupd_exec_default: OK');
