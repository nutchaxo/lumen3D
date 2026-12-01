// FINISH.md §6.5: the page globals of the macro page carry no test door in production. IJMacroPage.run / abort / _internals (the live folder
// handles among them) and IJApp._test exist only on a page loaded with globalThis.__IJ_MACRO_TEST__ === true, which only the test loaders set;
// no first-party file sets it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { loadMacroPage, DIR } from './ij_macro_page_fakes.mjs';
import { ROOT } from './harness.mjs';

// ── the macro page without the flag: what other page files call, nothing else ──
{
  const t = loadMacroPage({ testFlag: false });
  const P = t.page;
  assert.ok(P, 'IJMacroPage exists');
  for (const k of ['run', 'abort', '_internals']) assert.equal(P[k], undefined, 'no ' + k + ' without the test flag');
  for (const k of ['logLines', 'installedEntry', 'showError', 'clearLog']) assert.equal(typeof P[k], 'function', k + ' stays');
  assert.ok(Object.isFrozen(P), 'frozen');
}
// ── with the flag (what the four loaders do) ──
{
  const t = loadMacroPage();
  for (const k of ['run', 'abort']) assert.equal(typeof t.page[k], 'function', k + ' with the test flag');
  assert.equal(typeof t.page._internals, 'object');
}
// ── IJApp._test: only with the flag ──
{
  const src = fs.readFileSync(path.join(DIR, 'ij-app.js'), 'utf8') + '\n;globalThis.__IJApp = IJApp;';
  for (const flag of [undefined, true, 'true', 1]) {
    const ctx = { console, setTimeout, clearTimeout };
    if (flag !== undefined) ctx.__IJ_MACRO_TEST__ = flag;
    vm.createContext(ctx);
    vm.runInContext(src, ctx, { filename: 'ij-app.js' });
    const A = ctx.__IJApp;
    assert.equal(typeof A.mount, 'function');
    if (flag === true) assert.equal(typeof A._test, 'object', 'IJApp._test with the flag');
    else assert.equal(A._test, undefined, 'no IJApp._test with flag ' + String(flag));
  }
}
// ── no first-party file sets the flag; the plugin's files only compare it with === true ──
{
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'vendor' && e.name !== 'node_modules') walk(p); }
      else if (/\.(js|mjs|html)$/.test(e.name)) files.push(p);
    }
  })(path.join(ROOT, 'js'));
  for (const f of ['index.html', 'viewer.html', '2d.html', 'compare.html']) { const p = path.join(ROOT, f); if (fs.existsSync(p)) files.push(p); }
  assert.ok(files.length > 50, 'the first-party files were listed');
  const readers = [];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    if (!text.includes('__IJ_MACRO_TEST__')) continue;
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|\s)\/\/.*$/, '')).join('\n');
    assert.ok(!/__IJ_MACRO_TEST__\s*=[^=]/.test(code), path.relative(ROOT, f) + ' must not set the test flag');
    for (const m of code.matchAll(/__IJ_MACRO_TEST__(.{0,12})/g)) assert.ok(/^\s*===\s*true/.test(m[1]), path.relative(ROOT, f) + ': the flag is only compared with === true');
    readers.push(path.relative(ROOT, f).replace(/\\/g, '/'));
  }
  assert.deepEqual(readers.sort(), ['js/modules/studio/advanced-studio/ij-app.js', 'js/modules/studio/advanced-studio/ij-cmds-macro.js'], 'who reads the flag');
}
console.log('test_ij_macro_page_globals: ok');
