// pages-controls.js: a legacy `[]` where an object is expected, and typed slider values.
// Run: node tests/js/test_audit_f53_pages_controls.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

class Fake {
  constructor(tag) { this.tag = tag; this.children = []; this.handlers = {}; this.style = {}; this.attrs = {}; this.value = ''; this.className = ''; this.textContent = ''; }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(n, f) { (this.handlers[n] = this.handlers[n] || []).push(f); }
  setAttribute(k, v) { this.attrs[k] = v; }
  fire(n) { (this.handlers[n] || []).forEach((f) => f({})); }
  find(pred) { if (pred(this)) return this; for (const c of this.children) { const r = c.find && c.find(pred); if (r) return r; } return null; }
}
globalThis.document = { createElement: (t) => new Fake(t) };
globalThis.window = {};

const dir = mkdtempSync(path.join(tmpdir(), 'lumen-pc-'));
try {
  writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  writeFileSync(path.join(dir, 'shared.js'), [
    'export const t = (k, fb) => fb; export const refreshIcons = () => {};',
    "export const apiFetchStatus = async () => ({ ok: false, data: {} }); export const API_MEDIA = 'api/media.php';",
  ].join('\n'));
  writeFileSync(path.join(dir, 'pages-controls.js'), readFileSync(path.join(ROOT, 'js/pages/admin/pages-controls.js'), 'utf8'));
  const pc = await import(pathToFileURL(path.join(dir, 'pages-controls.js')).href);

  // A legacy [] on the path is replaced by an object; a real list on the path is kept.
  const w = { text: [], props: { subtitle: [], cta: { text: [] }, items: [{ q: [] }] } };
  pc.pathPut(w, 'text.fr', 'Titre');
  pc.pathPut(w, 'props.cta.text.fr', 'Go');
  pc.pathPut(w, 'props.items.0.q.fr', 'Q');
  const back = JSON.parse(JSON.stringify(w));
  assert.equal(back.text.fr, 'Titre');
  assert.equal(back.props.cta.text.fr, 'Go');
  assert.equal(back.props.items[0].q.fr, 'Q');
  assert.ok(Array.isArray(back.props.items));

  // Localized text typed into a legacy [].
  const obj = { props: { subtitle: [] } };
  const host = new Fake('div');
  let changes = 0;
  pc.renderFields(host, obj, [{ t: 'ltext', k: 'props.subtitle', l: 'S' }], { loc: 'fr', onChange: () => { changes++; } });
  const inp = host.find((n) => n.tag === 'input');
  inp.value = 'Bonjour'; inp.fire('input');
  assert.equal(JSON.parse(JSON.stringify(obj)).props.subtitle.fr, 'Bonjour');

  // Slider: out-of-range typing is not stored; leaving the field clamps and stores.
  const m = { props: {} };
  const h2 = new Fake('div');
  pc.renderFields(h2, m, [{ t: 'slider', k: 'props.size', l: 'Size', min: 10, max: 200, step: 1 }], { loc: 'fr', onChange: () => {} });
  const num = h2.find((n) => n.tag === 'input' && n.className === 'pbc-num');
  num.value = '5000'; num.fire('input');
  assert.equal(m.props.size, undefined, 'an out-of-range keystroke is previewed, not stored');
  num.fire('change');
  assert.equal(m.props.size, 200);
  assert.equal(num.value, '200');
  num.value = '50'; num.fire('input');
  assert.equal(m.props.size, 50);
  num.value = '-3'; num.fire('change');
  assert.equal(m.props.size, 10);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log('ok');
