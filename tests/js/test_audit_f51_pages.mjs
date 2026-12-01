// Page-level fixes: classic script loader of the admin, time-sync without echo,
// photograph stepping outside a filter, Studio guard, hero loop stop.
//
// Run: node tests/js/test_audit_f51_pages.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

// ── CompareTimeSync ──
{
  const ctx = vm.createContext({ console });
  vm.runInContext(read('js/pages/compare-policy.js') + '\n;globalThis.__T = CompareTimeSync;', ctx);
  const T = ctx.__T;
  const now = 1000;
  const a = { timeTotal: 10 };
  const b = { timeTotal: 10, noTimeEcho: true };
  const src = {};
  for (let f = 3; f <= 9; f++) T.relay([src, b], src, { value: f, total: 10, fraction: f / 9 }, now);
  assert.equal(b.timeExpect, undefined, 'a page that never echoes keeps no expectation');
  assert.equal(T.isEcho(b, { value: 5 }, now + 10), false, 'its report is the operator\'s own action');
  // legacy panel: a non-matching report clears the pending orders
  for (let f = 3; f <= 9; f++) T.expect(a, { value: f, total: 10 }, now);
  assert.equal(T.isEcho(a, { value: 1 }, now + 10), false);
  assert.equal(a.timeExpect.length, 0);
  T.expect(a, { value: 4, total: 10 }, now);
  assert.equal(T.isEcho(a, { value: 4 }, now + 10), true, 'a legacy echo is still swallowed');
}

// ── admin classic script loader ──
{
  const src = read('js/pages/admpan.js');
  const a = src.indexOf('const _scriptLoads');
  const b = src.indexOf('async function loadPageSystem');
  const body = src.slice(a, b);
  const appended = [];
  const document = {
    scripts: [],
    createElement: () => ({ getAttribute() { return this.src; }, remove() { document.scripts.splice(document.scripts.indexOf(this), 1); } }),
    head: { appendChild(s) { appended.push(s); document.scripts.push(s); } }
  };
  const ctx = vm.createContext({ document, V: '', Error, Promise, Map, console });
  vm.runInContext(body + '\n;globalThis.load = loadClassicScript;', ctx);
  const p1 = ctx.load('js/core/x.js');
  const p2 = ctx.load('js/core/x.js');
  assert.equal(p1, p2, 'concurrent calls share one promise');
  assert.equal(appended.length, 1);
  appended[0].onerror();
  await assert.rejects(p1);
  assert.equal(document.scripts.length, 0, 'the failed tag is removed');
  const p3 = ctx.load('js/core/x.js');
  assert.equal(appended.length, 2, 'retry fetches again');
  appended[1].onload();
  await p3;
  await ctx.load('js/core/x.js');
  assert.equal(appended.length, 2, 'a success is never injected twice');
}

// ── source checks ──
{
  const p2d = read('js/pages/2d.js');
  assert.match(p2d, /if \(idx < 0\) return delta > 0 \? list\[0\] : list\[list\.length - 1\]/);
  assert.match(p2d, /StudioEditor\.isOpen\?\.\(\)\) return;/);
  assert.match(p2d, /I18n\.onLanguageChange\(_onLanguageChange\)/);
  const landing = read('js/pages/landing.js');
  assert.match(landing, /_hero\.stop\(\)/);
  assert.match(landing, /stop\(\) \{ stopped = true; cancelAnimationFrame/);
}
console.log('ok');
