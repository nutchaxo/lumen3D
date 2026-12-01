// An abort while a CSRF wait is open clears it: a later run with the same token
// starts clean and a new refusal posts a new `csrf-stale`.
// Run: node tests/js/test_audit2_r13_upload_abort_csrf.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const src = fs.readFileSync(path.join(ROOT, 'js/workers/upload-worker.js'), 'utf8');
const out = [];
const self = { postMessage: (m) => out.push(m), addEventListener() {} };
const ctx = vm.createContext({ self, console, setTimeout, clearTimeout, fetch: async () => { throw new Error('net'); } });
vm.runInContext(src, ctx);

self.onmessage({ data: { type: 'config', endpoint: 'http://h/api/upload.php', csrf: 'tok-a', parallel: 1 } });
const p1 = vm.runInContext('waitForCsrf("tok-a")', ctx);
assert.equal(out.filter((m) => m.type === 'csrf-stale').length, 1);
self.onmessage({ data: { type: 'abort' } });
assert.equal(await p1, false);
assert.equal(vm.runInContext('_csrfWait', ctx), null);

self.onmessage({ data: { type: 'config', endpoint: 'http://h/api/upload.php', csrf: 'tok-a', parallel: 1 } });
const p2 = vm.runInContext('waitForCsrf("tok-a")', ctx);
assert.equal(out.filter((m) => m.type === 'csrf-stale').length, 2);
self.onmessage({ data: { type: 'csrf', csrf: 'tok-b' } });
assert.equal(await p2, true);
console.log('ok');
