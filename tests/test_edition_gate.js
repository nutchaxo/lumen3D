/* Conformance run of js/core/compat.js editionOk against the shared edition vector
   (node). Twins: tests/test_update_channel.py, tests/test_edition_gate.php. */
'use strict';
const fs = require('fs');
const path = require('path');

const Compat = require(path.join(__dirname, '..', 'js', 'core', 'compat.js'));
const vector = JSON.parse(fs.readFileSync(path.join(__dirname, 'edition-vector.json'), 'utf-8'));

let failed = 0;
for (const c of vector.cases) {
  const { ok, reason } = Compat.editionOk(c.platform, c.plugin, c.forced);
  if (ok !== c.expect) {
    failed++;
    console.log(`  FAIL platform=${JSON.stringify(c.platform)} plugin=${JSON.stringify(c.plugin)} forced=${c.forced}` +
      ` → ${ok} (expected ${c.expect}) [${c.why}] reason=${reason}`);
  }
}
const shown = [[Compat.displayVersion('1.98.0', 'official'), '1.98.0'],
               [Compat.displayVersion('1.98.0', 'fork_monlab'), '1.98.0-fork_monlab'],
               [Compat.displayVersion('1.98.0', null), '1.98.0']];
for (const [got, want] of shown) {
  if (got !== want) { failed++; console.log(`  FAIL displayVersion → ${got} (expected ${want})`); }
}
if (failed) {
  console.log(`${failed} EDITION CASES FAILED`);
  process.exit(1);
}
console.log(`ALL ${vector.cases.length + shown.length} EDITION CASES PASSED (js)`);
