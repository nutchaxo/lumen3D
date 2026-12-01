// InstanceConfig._safeHref: only http(s), mailto and same-site paths.
// Run: node tests/js/test_instance_config_href.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';

const src = readFileSync(path.join(ROOT, 'js/core/instance-config.js'), 'utf8');
const m = src.match(/function _safeHref\(url\) \{[\s\S]*?\r?\n  \}\r?\n/);
assert.ok(m, '_safeHref found');
assert.ok(/^[\x00-\x7f]*$/.test(m[0]), '_safeHref is pure ASCII');
const safe = new Function(m[0] + '; return _safeHref;')();
assert.equal(safe('java\nscript:x'), null);
assert.equal(safe('\u0001javascript:x'), null);
assert.equal(safe('/\\evil.com'), null);
assert.equal(safe('https://ok'), 'https://ok');
assert.equal(safe('/legal.html'), '/legal.html');
console.log('OK');
