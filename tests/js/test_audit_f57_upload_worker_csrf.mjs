// The worker's answer to a refused CSRF token: unchanged token ends the transfer,
// as a network loss when the manager could not reach the server.
// Run: node tests/js/test_audit_f57_upload_worker_csrf.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const src = fs.readFileSync(path.join(ROOT, 'js/workers/upload-worker.js'), 'utf8');

function boot() {
  const out = [];
  const self = { postMessage: (m) => out.push(m), addEventListener() {} };
  const ctx = vm.createContext({ self, console, setTimeout, clearTimeout, fetch: async () => { throw new Error('net'); } });
  vm.runInContext(src, ctx);
  return { out, self, ctx };
}

for (const [failed, reason] of [[true, 'network'], [undefined, 'unauthorized']]) {
  const { out, self, ctx } = boot();
  self.onmessage({ data: { type: 'config', endpoint: 'http://h/api/upload.php', csrf: 'tok-a', parallel: 1 } });
  vm.runInContext('waitForCsrf("tok-a")', ctx);
  assert.equal(out.filter((m) => m.type === 'csrf-stale').length, 1);
  self.onmessage({ data: { type: 'csrf', csrf: 'tok-a', ...(failed ? { failed } : {}) } });
  const fatal = out.find((m) => m.type === 'fatal');
  assert.ok(fatal);
  assert.equal(fatal.reason, reason);
}

// A fresh token releases the waiters without a fatal.
{
  const { out, self, ctx } = boot();
  self.onmessage({ data: { type: 'config', endpoint: 'http://h/api/upload.php', csrf: 'tok-a', parallel: 1 } });
  const p = vm.runInContext('waitForCsrf("tok-a")', ctx);
  self.onmessage({ data: { type: 'csrf', csrf: 'tok-d' } });
  assert.equal(await p, true);
  assert.equal(out.some((m) => m.type === 'fatal'), false);
}
console.log('ok');
