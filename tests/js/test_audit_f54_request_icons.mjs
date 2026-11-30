// Admin shared.js: opt-in request timeout, and a scoped icon refresh that leaves
// the icons outside its root alone.
//
// Run: node tests/js/test_audit_f54_request_icons.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

class El {
  constructor(tag, attrs = {}) { this.tagName = tag; this.attrs = new Map(Object.entries(attrs)); this.children = []; this.parentNode = null; }
  get attributes() { return [...this.attrs].map(([name, value]) => ({ name, value })); }
  getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null; }
  setAttribute(n, v) { this.attrs.set(n, String(v)); }
  add(c) { c.parentNode = this; this.children.push(c); return c; }
  replaceChild(n, o) { const i = this.children.indexOf(o); this.children[i] = n; n.parentNode = this; o.parentNode = null; }
  querySelectorAll() { const out = []; const walk = (e) => e.children.forEach((c) => { if (c.attrs.has('data-lucide')) out.push(c); walk(c); }); walk(this); return out; }
}
let fullRebuilds = 0;
globalThis.window = {
  addEventListener() {}, location: { origin: 'http://h' },
  lucide: {
    icons: { Save: ['svg', {}, []], Eye: ['svg', {}, []] },
    createElement: () => new El('svg'),
    createIcons: () => { fullRebuilds++; },
  },
};
globalThis.document = { getElementById: () => null, addEventListener() {}, querySelector: () => null };

const shared = await import(pathToFileURL(path.join(ROOT, 'js/pages/admin/shared.js')).href);

// A scoped refresh renders its own placeholders only.
{
  const a = new El('div'), b = new El('div');
  const pa = a.add(new El('i', { 'data-lucide': 'save' }));
  const svgB = b.add(new El('svg', { 'data-lucide': 'save', class: 'lucide lucide-save' }));
  shared.refreshIcons(a);
  assert.equal(a.children[0].tagName, 'svg');
  assert.notEqual(a.children[0], pa);
  assert.equal(a.children[0].getAttribute('class'), 'lucide lucide-save');
  assert.equal(b.children[0], svgB, 'an icon outside the root keeps its identity');
  shared.refreshIcons(a);
  const again = a.children[0];
  shared.refreshIcons(a);
  assert.equal(a.children[0], again, 'a rendered icon is not rebuilt');
  svgB.setAttribute('data-lucide', 'eye');
  shared.refreshIcons(b);
  assert.notEqual(b.children[0], svgB, 'a renamed svg is re-rendered');
  assert.equal(b.children[0].getAttribute('class'), 'lucide lucide-eye');
  assert.equal(fullRebuilds, 0);
  shared.refreshIcons();
  assert.equal(fullRebuilds, 1, 'no root: whole document');
}

// timeoutMs aborts a request that never answers.
{
  globalThis.fetch = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const keepAlive = setTimeout(() => {}, 2000);  // AbortSignal.timeout does not hold Node's loop
  const origErr = console.error; console.error = () => {};
  const data = await shared.apiFetch('/x', { timeoutMs: 50 });
  assert.equal(data, null);
  const st = await shared.apiFetchStatus('/x', { timeoutMs: 50 });
  console.error = origErr;
  clearTimeout(keepAlive);
  assert.equal(st.status, 0);
  assert.equal(st.ok, false);
}
console.log('ok');
