// _yieldToPaint must not wait on a suspended requestAnimationFrame, and the brick
// concurrency table must be read by the resolution part of a '@column' quality key.
// Run: node tests/js/test_audit_f27_yield_concurrency.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const src = readFileSync(path.join(ROOT, 'js/viewers/volume-viewer.js'), 'utf8');
function grab(re) {
  const m = src.match(re);
  assert.ok(m, `source block not found: ${re}`);
  return m[0];
}
const table = grab(/const BRICK_STREAM_CONCURRENCY = \{[^}]*\};/);
const qb = grab(/function _qualityBase\(key\) \{[\s\S]*?\n  \}\n/);
const conc = grab(/function _brickConcurrencyForQuality\(quality\) \{[\s\S]*?\n  \}\n/);
const yld = grab(/function _yieldToPaint\(\) \{[\s\S]*?\n  \}\n/);

function world(extra) {
  const ctx = vm.createContext({ window: {}, setTimeout, console, ...extra });
  vm.runInContext(`${table}\n${qb}\n${conc}\n${yld}\nthis.api = { conc: _brickConcurrencyForQuality, yld: _yieldToPaint };`, ctx);
  return ctx.api;
}

{
  const api = world({});
  assert.equal(api.conc('512x512@q30'), 32);
  assert.equal(api.conc('1024x1024@ll'), 32);
  assert.equal(api.conc('native@ll'), 16);
  assert.equal(api.conc('native'), 16);
  assert.equal(api.conc('lod3@q30'), 24);
}
{
  // rAF never fires, visible document: the fallback timer settles it.
  const api = world({ document: { hidden: false }, requestAnimationFrame() {} });
  const t0 = Date.now();
  await api.yld();
  assert.ok(Date.now() - t0 < 1000);
}
{
  // Hidden document: settles without waiting for a frame.
  const api = world({ document: { hidden: true }, requestAnimationFrame() {} });
  const t0 = Date.now();
  await api.yld();
  assert.ok(Date.now() - t0 < 90);
}
console.log('ok');
