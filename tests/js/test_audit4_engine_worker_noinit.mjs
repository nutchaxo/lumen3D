// engine-worker.js without an init message: a failing default engine load (index.js
// unreachable) answers WORKER_FAILED (not a DOMException's numeric code) and sticks.
// Run: node tests/js/test_audit4_engine_worker_noinit.mjs
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(path.join(ROOT, 'js/modules/tools/graphs/engine-worker.js'), 'utf8');
const posted = [];
const self = { postMessage: (m) => posted.push(m) };
const ctx = vm.createContext({
  self, console: { error() {}, log() {} },
  importScripts() { const e = new Error('NetworkError'); e.code = 19; throw e; },
});
vm.runInContext(src, ctx);

self.onmessage({ data: { id: 1, op: 'load', key: 'k', table: { cols: {} } } });
self.onmessage({ data: { id: 2, op: 'compute', key: 'k', spec: {} } });
self.onmessage({ data: { op: 'drop', key: 'k' } });
assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
  { id: 1, ok: false, code: 'WORKER_FAILED' },
  { id: 2, ok: false, code: 'WORKER_FAILED' },
]);
console.log('ok engine-worker no-init load failure -> WORKER_FAILED');
