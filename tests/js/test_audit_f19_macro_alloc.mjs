// Macro newImage refuses a stack the budget cannot hold before allocating a plane; the write-behind queue folds repeated
// roi / progress / status writes; selectionContains answers rect and mask selections without building a mask.
//
// Run: node tests/js/test_audit_f19_macro_alloc.mjs
import assert from 'node:assert/strict';
import { rt, okRun } from './ij_macro_rt_support.mjs';

// ---- newImage: noise / RGB black stacks over a small budget
{
  const t = await rt({ engine: { budgetBytes: 64 * 1024 * 1024 } });
  const before = t.page.images.length;
  for (const src of ['newImage("n", "8-bit noise", 1024, 1024, 200);', 'newImage("r", "RGB black", 1024, 1024, 100);',
    'newImage("w", "8-bit white", 1024, 1024, 500);', 'newImage("h", "8-bit black", 16, 16, 2, 10, 10);']) {
    const r = await t.run(src);
    if (src.indexOf('2, 10, 10') >= 0) { okRun(r, 'small hyperstack still fits'); continue; }
    assert.ok(r.result && r.result.error, 'refused: ' + src);
    assert.match(JSON.stringify(r.result.error), /err\.macNoMemory/, src);
  }
  assert.equal(t.page.images.length, before + 1, 'only the small hyperstack was created');
  t.close();
}

// ---- write-behind: a burst of selections and progress reports folds
{
  const t = await rt();
  await t.open({ name: 'a', width: 16, height: 16, bitDepth: 8, channels: [{ data: new Uint8Array(256) }] });
  const r = await t.run('for (i = 0; i < 3000; i++) { makeRectangle(i % 10, 0, 5, 5); showProgress(i, 3000); showStatus("s" + i); }');
  okRun(r, 'burst');
  const count = (op) => r.writes.filter((w) => w[0] === op).length;
  assert.ok(count('roi.set') < 60, 'roi.set folded: ' + count('roi.set'));
  assert.ok(count('progress.show') < 30, 'progress.show folded: ' + count('progress.show'));
  assert.ok(count('status.show') < 30, 'status.show folded: ' + count('status.show'));
  const last = r.writes.filter((w) => w[0] === 'roi.set').pop();
  assert.equal(last[1].roi.x, 2999 % 10, 'the last selection is kept');
  t.close();
}

// ---- selectionContains
{
  const t = await rt();
  await t.open({ name: 'a', width: 16, height: 16, bitDepth: 8, channels: [{ data: new Uint8Array(256) }] });
  const r = await t.run('makeRectangle(2, 2, 3, 3); s = ""; for (x = -1; x < 7; x++) s = s + selectionContains(x, 3); print(s); print(selectionContains(3, -1));');
  const log = okRun(r, 'rect');
  assert.equal(log[0], '00011100');
  assert.equal(log[1], '0');
  t.close();
}
console.log('ok');
