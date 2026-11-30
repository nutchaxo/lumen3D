// "#include" of a macro file (DOCS/studio-advanced/macros/FINISH.md §7.2, package PC): IJMacroParams.doInclude against ImageJ 1.54p's
// ij.plugin.frame.Editor.doInclude — the text the interpreter runs (line 1 becomes "//", the included file appended right after the last
// character of the source, "\r\n" made "\n", a missing file appends "Error: file not found" and shows "Include file not found:\n<path>"),
// then that text through the real interpreter: its Log and its error, line numbers included. Golden: tests/fixtures/ij-macro/include-golden.json
// (tools/ij_fixtures/macro/run_include.sh, IncludeGolden.java), the included files at /R/.
//
// Run: node tests/js/test_ij_macro_include.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT, loadModule } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const sandbox = { console };
sandbox.self = sandbox;
vm.createContext(sandbox);
for (const f of ['ij-macro-lang.js', 'ij-macro-params.js']) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), sandbox, { filename: f });
const P = sandbox.IJMacroParams;
const IJMacro = loadModule('js/modules/studio/advanced-studio/ij-macro-lang.js', 'IJMacro');
if (!P || typeof P.doInclude !== 'function') { console.log('SKIP IJMacroParams.doInclude absent'); process.exit(0); }
const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'include-golden.json'), 'utf8'));

// the files IncludeGolden.java wrote
const FILES = {
  '/R/lib.ijm': 'function twice(x) { return 2*x; }\nprint("lib loaded");\n',
  '/R/crlf.ijm': 'function thrice(x) { return 3*x; }\r\nprint("crlf lib");\r\n'
};
const read = async (p) => (Object.prototype.hasOwnProperty.call(FILES, p) ? FILES[p] : null);

let n = 0;
for (const [id, c] of Object.entries(G)) {
  const r = await P.doInclude(c.source, read);
  assert.equal(r.text, c.included, id + ': the text ImageJ runs');
  assert.equal(r.error || '', c.shown.replace(/\n$/, ''), id + ': the IJ.error a missing file shows');
  const log = [];
  const res = await IJMacro.run(r.text, { onLog: (x) => log.push(x) });
  assert.deepEqual(log, c.log, id + ': Log');
  const err = res.error ? [res.error.message, res.error.line] : null;
  assert.deepEqual(err, c.error ? [c.error.message, c.error.line] : null, id + ': error and its line');
  n++;
}

// the rules around it: a relative path under the macros folder, an http(s) path is the network (nothing read), a one-line text
const seen = [];
const r1 = await P.doInclude('#include lib.ijm\nprint(1);\n', async (p) => { seen.push(p); return 'x = 1;\n'; }, { macrosDir: '/Macros/' });
assert.deepEqual(seen, ['/Macros/lib.ijm'], 'a relative path goes under the macros folder');
assert.equal(r1.text, '//\nprint(1);\nx = 1;\n');
const r2 = await P.doInclude('#include https://example.org/a.ijm\nprint(1);\n', async () => { throw new Error('must not read'); });
assert.equal(r2.network, true, 'a URL is the network: the caller refuses it (err.macNetwork)');
assert.equal(r2.text, null);
const r3 = await P.doInclude('#include C:/m/lib.ijm\nprint(1);\n', async (p) => { seen.push(p); return null; }, { macrosDir: '/Macros/' });
assert.equal(seen[seen.length - 1], 'C:/m/lib.ijm', 'a drive path is absolute');
assert.equal(r3.error, 'Include file not found:\nC:/m/lib.ijm');
const r4 = await P.doInclude('print(1);\n', read);
assert.deepEqual([r4.text, r4.error], ['print(1);\n', null], 'no #include: the text unchanged');
const r5 = await P.doInclude('#include /R/lib.ijm', read);
assert.match(r5.error, /^java\.lang\.StringIndexOutOfBoundsException/, 'a one-line text: Java\'s substring(offset, -1) throws');

console.log('ok: ' + n + ' include cases equal ImageJ 1.54p, rules checked');
