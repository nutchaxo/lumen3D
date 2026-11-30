// formatDate on date-only / junk strings and normalizeSources on non-object entries.
// Run: node tests/js/test_audit_f39_core_inputs.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

// A zone west of UTC is where a date-only string parsed as UTC midnight slips to the previous day.
process.env.TZ = 'America/New_York';

const I18n = { getLanguage: () => 'en-US' };
const Utils = loadModule('js/core/utils.js', 'Utils', { I18n, console });
const out = Utils.formatDate('2026-03-01');
assert.ok(/Mar/.test(out) && /\b1\b/.test(out), `date-only stays on its day: ${out}`);
assert.equal(Utils.formatDate('Unknown'), '—');

const VSM = loadModule('js/core/volume-source-manager.js', 'VolumeSourceManager', { console: { warn() {}, log() {} } });
const res = VSM.normalizeSources({ volumeSources: [null, 5, 'bricks', { kind: 'bricks' }] });
assert.equal(res.length, 1);
assert.equal(res[0].kind, 'bricks');
assert.doesNotThrow(() => VSM.normalizeSources({ volumeSources: [null] }));
console.log('ok');
