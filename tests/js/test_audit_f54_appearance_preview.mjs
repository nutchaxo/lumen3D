// A theme edit pushes inline styles into the preview frame; discarding it must
// not leave the frame showing colours that were never saved: the next visit
// reloads the frame even when the saved theme is unchanged.
//
// Run: node tests/js/test_audit_f54_appearance_preview.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const THEME = { tokens: { '--color-primary': '#123456' }, dark: {}, light: {} };

function makeEl(id) {
  const node = {
    id, value: '', textContent: '', innerHTML: '', disabled: false, style: {}, src: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, setAttribute() {}, getAttribute: () => null,
    querySelector: () => null, querySelectorAll: () => [],
  };
  return node;
}

const els = new Map();
const el = (id) => { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); };
let reloads = 0;
const frame = el('appearance-preview');
frame.contentWindow = { location: { reload() { reloads++; } } };
frame.contentDocument = { documentElement: { style: { setProperty() {}, removeProperty() {} } }, defaultView: { getComputedStyle: () => ({ getPropertyValue: () => '' }) } };
el('appearance-root').querySelectorAll = () => [];

const src = readFileSync(path.join(ROOT, 'js/pages/admin/tab-appearance.js'), 'utf8')
  .replace(/^import\s[^;]*;/gm, '')
  .replace(/^export\s+(async\s+function|function|const|let|class)/gm, '$1')
  + '\n;globalThis.__A = { tab: AppearanceTab, setRadius: _setRadius, discard };';

const sandbox = {
  console, JSON, Math, Number, Array, Object, String, Boolean, Map, Promise, setTimeout,
  document: { querySelector: () => null, querySelectorAll: () => [] },
  API_SITE: 'api/site.php',
  t: (_k, d) => d ?? '', escHtml: (v) => String(v ?? ''), toast() {}, refreshIcons() {},
  el, apiFetch: async () => JSON.parse(JSON.stringify(THEME)), apiFetchStatus: async () => ({ ok: true }),
  setUnsaved() {}, bindTabSave() {}, registerDirtyGuard() {}, strongPair: () => null, confirm: () => true,
};
vm.createContext(sandbox);
vm.runInContext(src, sandbox, { filename: 'tab-appearance.js' });
const A = sandbox.__A;

A.tab.mount();
await A.tab.activate();
await new Promise((r) => setTimeout(r, 5));
assert.equal(reloads, 0, 'the first visit only gives the frame its src');

// Unchanged theme, nothing edited: no reload.
await A.tab.activate();
await new Promise((r) => setTimeout(r, 5));
assert.equal(reloads, 0, 'a clean revisit does not reload the frame');

// Edit, discard, come back with an identical saved theme: the frame is stale.
A.setRadius({ md: '12px', lg: '20px' });
A.discard();
await A.tab.activate();
await new Promise((r) => setTimeout(r, 5));
assert.equal(reloads, 1, 'a discarded edit forces the frame to reload');

await A.tab.activate();
await new Promise((r) => setTimeout(r, 5));
assert.equal(reloads, 1, 'and only once');

console.log('test_audit_f54_appearance_preview: OK');
