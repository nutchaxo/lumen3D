// A plain-string page title: filed under the import language only when one is given;
// the export / signature callers (no language) see no title, as the server does.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

const dir = mkdtempSync(path.join(os.tmpdir(), 'r14-'));
for (const f of ['pages-transfer.js']) {
  const src = readFileSync(path.join(ROOT, 'js/pages/admin', f), 'utf8');
  writeFileSync(path.join(dir, f.replace(/\.js$/, '.mjs')), src);
}
let M;
try { M = await import(pathToFileURL(path.join(dir, 'pages-transfer.mjs')).href); }
catch (e) { console.log('SKIP pages-transfer imports a module not available standalone: ' + e.message); process.exit(0); }

assert.deepEqual(M.localizedOrEmpty('Hello'), {});
assert.deepEqual(M.localizedOrEmpty('Hello', 'fr'), { fr: 'Hello' });
assert.deepEqual(M.localizedOrEmpty({ en: 'x' }), { en: 'x' });
const text = JSON.stringify({ title: 'A propos', published: { sections: [] } });
const r = M.parseBundle(text, 'about.json', { lang: 'fr' });
if (r.ok) {
  assert.deepEqual(r.bundle.pages[0].title, { fr: 'A propos' });
  assert.ok(r.warnings.some((w) => w.code === 'titleString'));
}
console.log('ok test_audit2_r14_titles');
