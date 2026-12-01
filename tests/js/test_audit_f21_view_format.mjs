// ij-view.js IJViewPure.d2s on doubles of 1e21 and above (toFixed answers in exponent notation there).
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const P = loadModule('js/modules/studio/advanced-studio/ij-view.js', 'IJViewPure');
assert.equal(P.d2s(1e21, 0), '1000000000000000000000');
assert.equal(P.d2s(-1.5e22, 2), '-15000000000000000000000.00');
assert.equal(P.d2s(1e19, 1), '10000000000000000000.0');
assert.equal(P.d2s(1.5, 0), '2');
assert.equal(P.d2s(-0.001, 2), '-0.00');
console.log('ok');
