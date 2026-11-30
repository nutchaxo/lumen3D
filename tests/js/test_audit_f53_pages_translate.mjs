// Every localized ({}) field of a new widget must be listed by the Translate panel.
// Run: node tests/js/test_audit_f53_pages_translate.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

globalThis.document = {};
const src = readFileSync(path.join(ROOT, 'js/pages/admin/tab-pages.js'), 'utf8');
const types = [...src.matchAll(/case '([a-z-]+)': return \{ id, type/g)].map((m) => m[1]);
const start = src.indexOf('function _newWidget(type)');
const end = src.indexOf('// ── Section / column model');
const newWidget = new Function('_id', src.slice(start, end) + '\nreturn _newWidget;')(() => 'x');

const dir = mkdtempSync(path.join(tmpdir(), 'lumen-pt-'));
try {
  writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  writeFileSync(path.join(dir, 'shared.js'), 'export const refreshIcons = () => {};');
  writeFileSync(path.join(dir, 'pages-translate.js'), readFileSync(path.join(ROOT, 'js/pages/admin/pages-translate.js'), 'utf8'));
  const { widgetEntries } = await import(pathToFileURL(path.join(dir, 'pages-translate.js')).href);

  const isEmptyObj = (v) => v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length;
  // [parent, key] of every empty-object field, walking objects and list items.
  const locFields = (v, out = []) => {
    if (Array.isArray(v)) { v.forEach((x) => locFields(x, out)); return out; }
    if (!v || typeof v !== 'object') return out;
    for (const [k, c] of Object.entries(v)) {
      if (isEmptyObj(c)) out.push([v, k]);
      else locFields(c, out);
    }
    return out;
  };
  assert.ok(types.length >= 25, 'widget types found: ' + types.length);
  for (const type of types) {
    const w = newWidget(type);
    const listed = widgetEntries(w);
    for (const [parent, key] of locFields(w)) {
      assert.ok(listed.some((e) => e.parent === parent && e.key === key), `${type}: ${key} is not listed by the Translate panel`);
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log('ok');
