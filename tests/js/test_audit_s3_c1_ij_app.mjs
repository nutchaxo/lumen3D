// Repairs of the controller (ij-app.js / ij-cmds-geom.js): a macro's Median radius is not capped by the dialog's limit;
// a point selection of hundreds of thousands of points does not overflow the call stack.
//
// Run: node tests/js/test_audit_s3_c1_ij_app.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { boot, DIR, MACRO_FILES } from './ij_harness.mjs';

for (const f of MACRO_FILES) {
  if (!fs.existsSync(path.join(DIR, f))) { console.log('SKIP test_audit_s3_c1_ij_app: ' + f + ' is absent'); process.exit(0); }
}

// a macro names its own radius: Median 500 and Mean 1500 are not refused by the options parser
{
  const t = await boot({ channels: 1, immediateMessages: true });
  await t.open();
  const r = await t.runMacro('newImage("m", "8-bit black", 32, 32, 1);\nrun("Median...", "radius=500");', {});
  assert.ok(r && r.ok, 'Median radius=500 ran: ' + JSON.stringify(r && r.error));
  const r2 = await t.runMacro('newImage("m2", "8-bit black", 32, 32, 1);\nrun("Mean...", "radius=1000");', {});
  assert.ok(r2 && r2.ok, 'Mean radius=1000 ran: ' + JSON.stringify(r2 && r2.error));
  t.close && t.close();
}

// no spread of a vertex list remains in the page files
for (const f of ['ij-app.js', 'ij-cmds-geom.js']) {
  const src = fs.readFileSync(path.join(DIR, f), 'utf8');
  assert.ok(!/Math\.(min|max)\(\.\.\.(xs|ys|roi\.points|st\.roi\.points)/.test(src), f + ' spreads a point list');
}
{
  const big = Array.from({ length: 300000 }, (_, i) => i);
  const minOf = (a) => { let m = Infinity; for (let i = 0; i < a.length; i++) m = Math.min(m, a[i]); return m; };
  assert.equal(minOf(big), 0);
  assert.throws(() => Math.min(...big), RangeError);
}
console.log('audit s3 c1 ij_app: OK');
process.exit(0);
