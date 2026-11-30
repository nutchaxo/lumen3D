// Structural checks of cross-file follow-ups in js/pages/viewer.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = fs.readFileSync(path.join(root, 'js/pages/viewer.js'), 'utf8');

// every QUALITY_STATUS reply of SET_QUALITY names the level it answers
const h = src.slice(src.indexOf("data.type === 'SET_QUALITY'"), src.indexOf("data.type === 'SET_SAMPLE_UPSIDE_DOWN'"));
const replies = h.match(/type: 'QUALITY_STATUS'[^;]*?\}/g) || [];
assert.ok(replies.length >= 4);
for (const r of replies) assert.ok(r.includes('requested'), r);

// rename change does not rebuild the list under the pointer
const rn = src.slice(src.indexOf("action === 'rename' && event.type === 'change'"));
const body = rn.slice(0, rn.indexOf("action === 'toggle-color'"));
assert.ok(!/_renderVolumeMeasurement\(\)/.test(body.replace(/\/\/.*$/gm, '')));

// panel features announce no time echo; tracking pagehide respects bfcache
assert.ok(/timeEcho: false/.test(src));
assert.ok(/addEventListener\('pagehide', \(e\) => \{\s*if \(e && e\.persisted\) return;/.test(src));
console.log('ok');
