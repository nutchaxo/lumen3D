import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../js/pages/compare.js', import.meta.url), 'utf8');
assert.ok(/phase === 'superseded' && CompareQuality\.isQuality\(data\.quality\)\) panel\.quality = data\.quality/.test(src), 'a superseded reload adopts the level the page streams at');
assert.ok(/typeof data\.calibrated === 'boolean'/.test(src), 'PANEL_DATASET refreshes features.calibrated');
assert.ok(/panel\.pendingState = panel\.restoreState;\s*panel\.restored = false;/.test(src), 'retry re-posts the restored workspace');
console.log('ok');
