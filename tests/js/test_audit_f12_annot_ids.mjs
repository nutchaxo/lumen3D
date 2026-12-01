// Annotation ids stay the same under the Set-based lookup, a 100 000-item batch is fast, over the cap it throws before any work.
import assert from 'node:assert/strict';
import { boot } from './ij_harness.mjs';

const t = await boot({ pageSources: { 'ij-cmds-fiji.js': `IJApp.extend({ pkg: 'fiji', commands: [{ id: 'zHand', menu: ['Process'], order: 990, run(api) { globalThis.__api = api; } }] });` } });
await t.open();
await t.runCommand('zHand');
const api = t.page.__api;
const id = t.activeId();

// reference: the previous quadratic rule
function oldIds(raws) {
  let seq = 0; const out = [];
  for (const raw of raws) {
    const rid = raw && typeof raw.id === 'string' && raw.id && raw.id.length <= 64 ? raw.id : null;
    if (rid) { const m = /^a(\d+)$/.exec(rid); if (m) seq = Math.max(seq, Number(m[1])); }
    out.push(rid && !out.some((x) => x === rid) ? rid : 'a' + (++seq));
  }
  return out;
}
const mix = [{ id: 'x', kind: 'rect', x: 0, y: 0, w: 1, h: 1 }, { id: 'x', kind: 'rect', x: 0, y: 0, w: 1, h: 1 }, { kind: 'rect', x: 0, y: 0, w: 1, h: 1 },
  { id: 'a7', kind: 'rect', x: 0, y: 0, w: 1, h: 1 }, { id: 'a7', kind: 'rect', x: 0, y: 0, w: 1, h: 1 }, { kind: 'rect', x: 0, y: 0, w: 1, h: 1 }];
api.annotations.set(id, mix);
assert.deepEqual(Array.from(api.annotations.get(id).items.map((i) => i.id)), oldIds(mix));

const big = [];
for (let i = 0; i < 100000; i++) big.push({ kind: 'rect', x: 0, y: 0, w: 1, h: 1, id: i % 3 === 0 ? 'm' + (i % 500) : undefined });
const t0 = Date.now();
api.annotations.set(id, big);
assert.ok(Date.now() - t0 < 5000, 'set of 100 000 items took ' + (Date.now() - t0) + ' ms');
const ids = api.annotations.get(id).items.map((i) => i.id);
assert.equal(new Set(ids).size, ids.length, 'ids unique');
let err = null;
try { api.annotations.add(id, [{ kind: 'rect', x: 0, y: 0, w: 1, h: 1 }]); } catch (e) { err = e; }
assert.ok(err && err.code === 'IJ_BAD_ARGS', 'over the cap');
t.close();
console.log('ok');
