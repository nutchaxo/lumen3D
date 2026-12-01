// Admin plumbing fixes: Edit on a dataset honours a refused tab switch, the Markdown
// renderers survive pathological nesting / unmatched brackets, no NUL byte in the
// admin sources, and the migration worker pool re-prepares a reset job.
//
// Run: node tests/js/test_audit_f52_admin.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

// ── bus.openDataset ──
{
  globalThis.window = { addEventListener() {}, location: { origin: 'http://h' } };
  globalThis.document = { title: 'T', getElementById: () => null, addEventListener() {}, querySelector: () => null };
  const bus = await imp('js/pages/admin/bus.js');
  const opened = [];
  bus.setDatasetOpener((id) => opened.push(id));
  bus.setNavigator(() => false);
  bus.openDataset('3d/a');
  assert.deepEqual(opened, [], 'refused switch: nothing opened');
  bus.setNavigator(() => true);
  bus.openDataset('3d/b');
  bus.setNavigator(() => undefined);
  bus.openDataset('3d/c');
  assert.deepEqual(opened, ['3d/b', '3d/c']);
  // a refused switch must not park the id for a later visit either
  bus.setDatasetOpener(null);
  bus.setNavigator(() => false);
  bus.openDataset('3d/d');
  bus.setDatasetOpener((id) => opened.push(id));
  assert.deepEqual(opened, ['3d/b', '3d/c']);
}

// ── markdown ──
{
  const { renderMarkdown, renderReleaseNotesTree } = await imp('js/pages/admin/markdown.js');
  const cases = [
    '>'.repeat(30000) + ' x',
    '- '.repeat(20000) + 'x',
    '[a]('.repeat(16000),
    '[x](y) '.repeat(10) + '['.repeat(2000) + ']'.repeat(2000) + '(u)',
    ('[[a](u)](u)').repeat(1) + '[[[['.repeat(3000),
    '## [ADDED]\n' + '- **t**: ' + '>'.repeat(20000) + ' x',
  ];
  for (const c of cases) {
    for (const f of [renderMarkdown, renderReleaseNotesTree]) {
      let out;
      assert.doesNotThrow(() => { out = f(c); });
      assert.ok(!/<(?!\/?(?:p|ul|ol|li|blockquote|div|span|details|summary|a|code|strong|em|del|br|h\d|hr|kbd|sub|sup|table|thead|tbody|tr|th|td|pre)[ >])/i.test(out), 'no raw tag from the source');
    }
  }
  const nested = '[a '.repeat(20) + ']'.repeat(20) + '(https://x.y)';
  assert.doesNotThrow(() => renderMarkdown(nested));
  for (const c of ['['.repeat(60000), ('['.repeat(80) + '\n').repeat(700)]) {
    for (const f of [renderMarkdown, renderReleaseNotesTree]) {
      const t0 = Date.now();
      f(c);
      assert.ok(Date.now() - t0 < 1500, 'unmatched brackets stay linear-ish');
    }
  }
  assert.ok(renderMarkdown('[a](https://x.y)').includes('href="https://x.y"'));
  assert.equal(renderMarkdown('a\u0000b').includes('\u0000'), false);
}

// ── no NUL byte in the admin sources ──
{
  const dir = path.join(ROOT, 'js/pages/admin');
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    assert.ok(!readFileSync(path.join(dir, f)).includes(0), `${f} holds a NUL byte`);
  }
}

// ── WorkerPool: a new job generation re-prepares, same generation does not; csrf relay ──
{
  const { WorkerPool } = await imp('js/pages/admin/migration-runner.js');
  const log = [];
  let csrf = 'a';
  const spawn = () => ({
    onmessage: null, onerror: null,
    postMessage(msg) {
      log.push(msg);
      if (msg.type === 'prepare') setTimeout(() => this.onmessage({ data: { type: 'prepared', reqId: msg.reqId, ok: true } }), 0);
    },
    terminate() {},
  });
  const pool = new WorkerPool({ spawn, workers: 1, slots: 1, endpoint: 'x', csrf: () => csrf });
  const count = (t) => log.filter((m) => m.type === t).length;
  await pool.prepare('3d/a', 'm002-planes', 'http://h/', 'g1');
  await pool.prepare('3d/a', 'm002-planes', 'http://h/', 'g1');
  assert.equal(count('prepare'), 1);
  assert.equal(count('forget'), 0);
  await pool.prepare('3d/a', 'm002-planes', 'http://h/', 'g2');
  assert.equal(count('forget'), 1);
  assert.equal(count('prepare'), 2);
  csrf = 'b';
  pool.refreshCsrf();
  assert.equal(log.filter((m) => m.type === 'config').pop().csrf, 'b');
  pool.terminate();
}
console.log('ok');
