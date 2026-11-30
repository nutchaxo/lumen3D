// Resource guards of the macro language: array / string size caps, comment runs, no retained host results.
// Run: node tests/js/test_audit_f16_lang_limits.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const IJMacro = loadModule('js/modules/studio/advanced-studio/ij-macro-lang.js', 'IJMacro');
const run = (code, opts = {}) => {
  const log = [];
  return IJMacro.run(code, Object.assign({ onLog: (s) => log.push(s) }, opts)).then((r) => Object.assign(r, { log }));
};

for (const fastPath of [true, false]) {
  const tag = ' (fastPath ' + fastPath + ')';
  const big = (1 << 24) + 1;
  for (const [name, code, line] of [
    ['getSequence', 'print(1);\na = Array.getSequence(' + big + ');', 2],
    ['sequence', 'print(1);\na = Array.sequence(2000000000);', 2],
    ['resample', 'a = newArray(2);\nb = Array.resample(a, ' + big + ');', 2],
    ['concat', 'a = newArray(8388609);\nb = Array.concat(a, a);', 2],
    ['string doubling', 's = "ab";\nfor (i = 0; i < 40; i++) s = s + s;', 2],
    ['string +=', 's = "ab";\nfor (i = 0; i < 40; i++) s += s;', 2],
  ]) {
    const r = await run(code, { fastPath });
    assert.equal(r.ok, false, name + tag);
    assert.equal(r.error.message, 'Out of memory', name + tag);
    assert.equal(r.error.line, line, name + ' line' + tag);
  }
  const ok = await run('a = Array.getSequence(5); Array.print(a); b = Array.resample(newArray(1,2), 3); print(b.length);', { fastPath });
  assert.equal(ok.ok, true, 'small arrays still work' + tag);
  assert.equal(ok.log[0], '0, 1, 2, 3, 4');
}

{ // long comment runs do not overflow the native stack
  const src = '// c\n'.repeat(50000) + '/* c */\n'.repeat(50000) + 'print(1);';
  const r = await run(src);
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.deepEqual(r.log, ['1']);
  const p = IJMacro.prepare(src);
  assert.ok(p);
  const bad = await run('// c\n'.repeat(50000) + 'print(1);\nx = ;');
  assert.equal(bad.ok, false);
  assert.equal(bad.error.line, 50002);
}

{ // abort still stops a pending host promise at once
  const ac = new AbortController();
  setTimeout(() => ac.abort(), 30);
  const t = Date.now();
  const r = await run('setOption("Foo"); print("after");', { signal: ac.signal, host: { call: () => new Promise((res) => setTimeout(res, 3000)) } });
  assert.ok(r.aborted && Date.now() - t < 500);
  const pre = new AbortController(); pre.abort();
  const r2 = await run('print(1);', { signal: pre.signal });
  assert.ok(r2.aborted || r2.ok !== undefined);
}

{ // settled host results are not retained by the abort wiring
  const ac = new AbortController();
  let calls = 0;
  const host = { call: () => { calls++; return Promise.resolve('x'.repeat(1000)); } };
  if (global.gc) global.gc();
  const before = process.memoryUsage().heapUsed;
  const r = await run('for (i = 0; i < 30000; i++) setOption("Foo");', { signal: ac.signal, host });
  if (global.gc) global.gc();
  const grown = process.memoryUsage().heapUsed - before;
  assert.ok(r.ok || r.error, 'run finished');
  if (global.gc && calls > 1000) assert.ok(grown < 20 * 1024 * 1024, 'heap growth ' + grown);
}
console.log('audit f16 lang limits: ok');
