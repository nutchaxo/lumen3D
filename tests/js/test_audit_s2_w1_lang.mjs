// Macro language hardening: split cap, addUserFunctions in one pass, String.format precision, IJ.pad, Array.rotate,
// native errors of pixelProgram, macroMath RGB scratch.
// Run: node tests/js/test_audit_s2_w1_lang.mjs
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadModule, ROOT } from './harness.mjs';
import { engineContext } from './ij_macro_worker_extras_support.mjs';

const REL = 'js/modules/studio/advanced-studio/ij-macro-lang.js';
const IJMacro = loadModule(REL, 'IJMacro');
const run = (code, opts = {}) => {
  const log = [];
  return IJMacro.run(code, Object.assign({ onLog: (s) => log.push(s) }, opts)).then((r) => Object.assign(r, { log }));
};

// S9a-2: split of a string with more than 2^24 elements.
// The cap itself (2^24) is the real one for whitespace and line splits (cheap: 600 MB peak). A comma split of 2^24 + 1 elements
// needs ~2.5 GB, which a CI runner may not give: that path runs on a copy of the module whose cap is lowered to 2^16 by a
// checked text substitution, so the same code (javaSplit bounded by cap + 1, the check after it) is proved with 4 MB of strings.
const CAP_BITS = 16, CAP = 1 << CAP_BITS;
const capSrc = readFileSync(path.join(ROOT, REL), 'utf8');
assert.ok(capSrc.includes('MAX_ARRAY_ELEMENTS = 1 << 24'), 'the array cap is 2^24');
assert.ok(capSrc.split('MAX_ARRAY_ELEMENTS = 1 << 24').length === 2, 'the cap is declared once');
const Small = (() => {
  const c = vm.createContext({ console, setTimeout, clearTimeout });
  vm.runInContext(capSrc.replace('MAX_ARRAY_ELEMENTS = 1 << 24', 'MAX_ARRAY_ELEMENTS = 1 << ' + CAP_BITS) + '\n;globalThis.__M__ = IJMacro;', c, { filename: REL });
  return c.__M__;
})();
const runOn = (M, code, opts = {}) => {
  const log = [];
  return M.run(code, Object.assign({ onLog: (s) => log.push(s) }, opts)).then((r) => Object.assign(r, { log }));
};
for (const fastPath of [true, false]) {
  const tag = ' (fastPath ' + fastPath + ')';
  // the generated sync twin (fastPath) takes the real size, the generator-based path the lowered cap: one 2^25-char string at a time
  for (const [name, code] of fastPath ? [
    ['whitespace', 's = "x ";\nfor (i = 0; i < 25; i++) s = s + s;\na = split(s);'],
    ['lines', 's = "x\\n";\nfor (i = 0; i < 25; i++) s = s + s;\na = split(s, "\\n");'],
  ] : []) {
    const r = await run(code, { fastPath });
    assert.equal(r.ok, false, name + tag);
    assert.equal(r.error.message, 'Out of memory', name + tag);
    assert.equal(r.error.line, 3, name + ' line' + tag);
  }
  for (const [name, code] of [
    ['comma', 's = "x,";\nfor (i = 0; i < ' + (CAP_BITS + 1) + '; i++) s = s + s;\na = split(s, ",");'],
    ['semicolon', 's = "x;";\nfor (i = 0; i < ' + (CAP_BITS + 1) + '; i++) s = s + s;\na = split(s, ";");'],
    ['whitespace', 's = "x ";\nfor (i = 0; i < ' + (CAP_BITS + 1) + '; i++) s = s + s;\na = split(s);'],
    ['lines', 's = "x\\n";\nfor (i = 0; i < ' + (CAP_BITS + 1) + '; i++) s = s + s;\na = split(s, "\\n");'],
  ]) {
    const r = await runOn(Small, code, { fastPath });
    assert.equal(r.ok, false, 'capped ' + name + tag);
    assert.equal(r.error.message, 'Out of memory', 'capped ' + name + tag);
    assert.equal(r.error.line, 3, 'capped ' + name + ' line' + tag);
  }
  // n commas split into n + 1 elements: both sizes exceed the cap, one element fewer is accepted
  for (const n of [CAP + 1, CAP]) {
    const r = await runOn(Small, 's = String.pad("", ' + n + ');\ns = replace(s, "0", ",");\na = split(s, ",");', { fastPath });
    assert.equal(r.ok, false, 'boundary ' + n + tag);
    assert.equal(r.error.message, 'Out of memory', 'boundary ' + n + tag);
    assert.equal(r.error.line, 3, 'boundary line' + tag);
  }
  const fits = await runOn(Small, 's = String.pad("", ' + (CAP - 1) + ');\ns = replace(s, "0", ",");\na = split(s, ",");\nprint(a.length);', { fastPath });
  assert.equal(fits.ok, true, 'exactly the cap is accepted' + tag);
  assert.deepEqual(fits.log, [String(CAP)], 'exactly the cap is accepted' + tag);
  const ok = await run('a = split("a,b,,c", ","); print(a.length); a = split("a b  c"); print(a.length); a = split("a\\nb\\n", "\\n"); print(a.length);', { fastPath });
  assert.deepEqual(ok.log, ['4', '3', '2'], 'split keeps its result' + tag);
}

// S9b-4: String.format precision
{
  const r = await run('s = String.format("%.200000000f", 1);');
  assert.equal(r.ok, false);
  assert.match(r.error.message, /OutOfMemoryError/);
  const ok = await run('print(String.format("%.3f", 1));');
  assert.deepEqual(ok.log, ['1.000']);
}

// S9b-5: IJ.pad
{
  const r = await run('print(IJ.pad(-5, 5)); print(IJ.pad("abc", 2)); print(IJ.pad(7, 3)); s = IJ.pad(1, ' + (1 << 24) + '); print(lengthOf(s));');
  assert.deepEqual(r.log, ['000-5', 'abc', '007', String(1 << 24)]);
  // The old loop (`while (s.length < n) s = '0' + s`) took ~850 ms for one pad of 2^24 digits, the one-allocation version ~2 ms:
  // sixteen of them make the old code 14 s and the new one tens of ms, so a bound far above CI noise still tells them apart.
  const t = Date.now();
  const r2 = await run('for (i = 0; i < 16; i++) s = IJ.pad(1, ' + (1 << 24) + ');\nprint(lengthOf(s));');
  const ms = Date.now() - t;
  assert.deepEqual(r2.log, [String(1 << 24)]);
  assert.ok(ms < 3000, 'pad is one allocation: 16 pads of 2^24 digits in ' + ms + ' ms');
}

// S9b-3: Array.rotate of a negative shift
for (const fastPath of [true, false]) {
  for (const len of [1, 2, 7]) {
    for (const rot of [-1, -len - 1, -2147483648, 3, 0]) {
      const src = 'a = Array.getSequence(' + len + '); a = Array.rotate(a, ' + rot + '); Array.print(a);';
      const r = await run(src, { fastPath });
      const k = ((rot % len) + len) % len;
      const want = new Array(len);
      for (let i = 0; i < len; i++) want[(i + k) % len] = i;
      assert.equal(r.log[0], want.join(', '), 'rotate ' + len + ' ' + rot);
    }
  }
}

// The old code added len until the shift was positive: 2^31 / len steps (~580 ms for one rotate of a 1-element array by -2^31).
// Twenty such rotates take 12 s on the old code and a few ms now.
for (const fastPath of [true, false]) {
  const t = Date.now();
  const r = await run('a = Array.getSequence(1); for (i = 0; i < 20; i++) a = Array.rotate(a, -2147483648);\nprint(a.length, a[0]);', { fastPath });
  const ms = Date.now() - t;
  assert.deepEqual(r.log, ['1 0'], 'rotate of one element' + (fastPath ? ' (fastPath)' : ''));
  assert.ok(ms < 3000, 'rotate by a huge negative shift is one modulo: ' + ms + ' ms');
}

// S9a-4: addUserFunctions in one pass gives the tokens and symbols of the old per-definition scan
{
  const { createHash } = await import('node:crypto');
  const dump = (pgm) => createHash('sha256').update(JSON.stringify({ code: Array.from(pgm.code), table: pgm.table.map((s) => (s ? [s.str, s.type, s.value] : null)) })).digest('hex').slice(0, 24);
  // the token dumps of the per-definition scan this pass replaced (plugin 1.8.0), one per sample below
  const REFERENCE = ['b60cd4f5bb0624481fc86074', 'c7f8b317fc0460d267e75d53', '0fae4f4044d42939ae059a5d', '891cd0467ca4e4f3d13393ba', 'c932dc7bfaf130c1100203cb', '141acf8db9f4df7c0520c846', '5dcd3e5082157544fa71a7f7'];
  const samples = [
    'function f(a) { return a + 1; }\nfunction f(a) { return a + 2; }\nprint(f(1));',
    'function abs(a) { return 5; }\nfunction abs(a) { return 6; }\nprint(abs(1)); print(abs(2));',
    'print(g(1)); function g(n) { if (n > 3) return n; return g(n + 1); }',
    'function sin(x) { return x; } function sin(x) { return 2; } function cos(x) { return sin(x); }\nprint(sin(1) + cos(2));',
    'function getTitle() { return "t"; }\nfunction newArray(n) { return n; }\nprint(getTitle(), newArray(2));',
    'function a() { b(); } function b() { a(); } function a() { return 1; }\na();',
    'x = 1; print(x);',
  ];
  samples.forEach((src, k) => assert.equal(dump(IJMacro.tokenize(src)), REFERENCE[k], src));
  const r1 = await run(samples[0]);
  assert.deepEqual(r1.log, ['3']);
  const r2 = await run('function abs(a) { return 5; }\nprint(abs(-3));');
  assert.deepEqual(r2.log, ['5']);
  const r3 = await run(samples[2]);
  assert.deepEqual(r3.log, ['4']);
  // the old scan per definition made 16000 functions cost 2.1 s (4000: 143 ms): quadratic. The growth from 8000 to 32000 functions
  // is 4 for a linear pass and 16 for a quadratic one; the minimum of three runs keeps a loaded runner out of the ratio.
  const fns = (n) => { let src = ''; for (let i = 0; i < n; i++) src += 'function fn' + i + '(a) { return a; }\n'; return src + 'print(fn' + (n - 1) + '(7));'; };
  const best = (src) => { IJMacro.tokenize(src); let m = Infinity; for (let k = 0; k < 3; k++) { const t = Date.now(); IJMacro.tokenize(src); m = Math.min(m, Date.now() - t); } return m; };
  const small = best(fns(8000)), large = best(fns(32000));
  assert.ok(large < 8 * small + 100, 'tokenize is linear in the number of functions: 8000 -> ' + small + ' ms, 32000 -> ' + large + ' ms');
}

// S9b-7: pixelProgram maps native errors to the macro error run() reports
{
  let boom = null;
  const M = Object.create(Math);
  M.pow = (a, b) => { if (boom) throw new RangeError(boom); return Math.pow(a, b); };
  const L = loadModule(REL, 'IJMacro', { Math: M, RangeError });
  for (const [msg, want] of [['Invalid string length', 'Out of memory'], ['Maximum call stack size exceeded', 'Stack overflow']]) {
    boom = null;
    const p = await L.pixelProgram('v = pow(v, 2);', {});
    assert.equal(p.ok, true);
    p.set('v', 3);
    boom = msg;
    const e1 = p.runSync();
    assert.ok(e1 && e1.message === want, 'runSync ' + msg + ' -> ' + (e1 && e1.message));
    const e2 = await p.runAsync();
    assert.ok(e2 && e2.message === want, 'runAsync ' + msg + ' -> ' + (e2 && e2.message));
    p.dispose();
    boom = msg;
    const s = await L.pixelProgram('v = pow(v, 2);\nx = pow(2, 3);', {});
    boom = null;
    assert.equal(s.ok, false);
    assert.equal(s.error.message, want);
  }
  boom = null;
  const other = await L.pixelProgram('v = pow(v, 2);', {});
  boom = 'something else';
  const e = other.runSync();
  assert.match(e.message, /^Internal error: something else/);
  boom = null;
  const q = await L.pixelProgram('v = pow(v, 2);', {});
  assert.equal(q.runSync(), null);
}

// S13a-5: macroMath RGB scratch
{
  const W = engineContext();
  const spec = W.IJOpRegistry.get('macroMath');
  assert.equal(spec.scratchBytes({ rgb: true, width: 100, height: 50 }, { code: 'v=v' }), 3 * 100 * 50);
}
console.log('test_audit_s2_w1_lang: ok');
