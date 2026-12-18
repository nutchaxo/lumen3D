// Admin Data integrity tab: its results live as long as the admin page, while Data updates
// converts datasets beside it. Coming back to the tab re-reads the rows a data update can
// have changed (below the latest format, or naming an update's folders), and only those,
// so a dataset converted since the check-up no longer reads "v4"; the card says when the
// check-up ran.
//
// Run: node tests/js/test_admin_integrity_refresh.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

function setup({ list, check }) {
  const src = readFileSync(path.join(ROOT, 'js/pages/admin/tab-dataset-integrity.js'), 'utf8')
    .replace(/^import\s[^;]*;/gm, '')
    .replace(/^export\s+(function|const|let|class)/gm, '$1');
  const body = { tagName: 'BODY' };
  const doc = { body, documentElement: {}, activeElement: body };
  const root = {
    innerHTML: '',
    contains: () => false,
    querySelectorAll: () => [],
  };
  const requests = [];
  const sandbox = {
    JSON, Object, Array, String, Promise, Set, Number, Error,
    console: { error() {}, warn() {}, log() {} },
    document: doc,
    Utils: { datasetTypeLabel: (x) => x },
    t: (k, d) => d,
    escHtml: (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    apiFetch: async () => list(),
    fetch: async (url) => {
      const id = decodeURIComponent(String(url).split('dataset=')[1]);
      requests.push(id);
      return check(id);
    },
    refreshIcons() {},
    el: (id) => (id === 'dataset-integrity-root' ? root : null),
  };
  vm.runInContext(src + '\n;globalThis.__T = { tab: DatasetIntegrityTab, run, dependsOnUpdates, rows: () => _rows };',
    vm.createContext(sandbox), { filename: 'tab-dataset-integrity.js' });
  return { T: sandbox.__T, root, requests };
}

const reply = (result) => ({ status: 200, text: async () => JSON.stringify({ result }) });
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); };
const row = (id, version, findings = []) => ({
  id, name: id, staged: false, format: { version, schema: `iribhm-bricks-v${version === 4 ? 3 : version}` },
  status: findings.some((f) => f.level === 'error') ? 'error' : findings.some((f) => f.level === 'warn') ? 'warn' : 'ok',
  findings,
});
const NOT_LATEST = { level: 'warn', code: 'not_latest_format', detail: 'm005-matrix,m006-q30' };
const NO_THUMB = { level: 'warn', code: 'missing_thumbnail' };
const DATASETS = ['3d/a', '3d/b', '3d/c'].map((id) => ({ id, type: '3d', folder: id.slice(3), staged: false }));

// 1. Which results depend on the data updates.
{
  const { T } = setup({ list: () => null, check: async () => null });
  assert.equal(T.dependsOnUpdates(row('3d/a', 4, [NOT_LATEST]), 6), true, 'below the latest format');
  assert.equal(T.dependsOnUpdates(row('3d/a', 4), 6), true, 'below the latest format, even with no finding');
  assert.equal(T.dependsOnUpdates(row('3d/b', 6), 6), false, 'up to date and clean');
  assert.equal(T.dependsOnUpdates(row('3d/c', 6, [NO_THUMB]), 6), false, 'a finding no update changes');
  assert.equal(T.dependsOnUpdates(row('3d/d', 6, [{ level: 'warn', code: 'interrupted_update' }]), 6), true);
  assert.equal(T.dependsOnUpdates(row('3d/d', 6, [{ level: 'info', code: 'update_in_progress' }]), 6), true);
  assert.equal(T.dependsOnUpdates(row('3d/e', 4, []), null), false, 'no latest known: only the findings count');
  assert.equal(T.dependsOnUpdates(null, 6), false);
}

// 2. Coming back re-reads only the rows an update can have changed, and shows the new verdict.
{
  const server = { '3d/a': row('3d/a', 4, [NOT_LATEST]), '3d/b': row('3d/b', 6), '3d/c': row('3d/c', 6, [NO_THUMB]) };
  const s = setup({ list: () => ({ latest: 6, datasets: DATASETS }), check: async (id) => reply(server[id]) });
  s.T.tab.mount();
  await s.T.run();
  assert.deepEqual(s.requests.sort(), ['3d/a', '3d/b', '3d/c']);
  assert.match(s.root.innerHTML, /Checked at /, 'the card says when the check-up ran');
  assert.match(s.root.innerHTML, /<td>v4 /, 'a is read at format 4');

  server['3d/a'] = row('3d/a', 6);          // Data updates converted it meanwhile
  s.requests.length = 0;
  s.T.tab.activate();
  await flush();
  assert.deepEqual(s.requests, ['3d/a'], 'only the row below the latest format is re-read');
  assert.doesNotMatch(s.root.innerHTML, /<td>v4 /, 'the converted dataset no longer reads v4');
  assert.equal(s.T.rows().find((r) => r.id === '3d/a').result.status, 'ok');

  s.requests.length = 0;
  s.T.tab.activate();
  await flush();
  assert.deepEqual(s.requests, [], 'nothing left to re-read: no request');
}

// 3. No refresh while a check-up runs, and a check-up started during a refresh wins.
{
  const gates = [];
  let mode = 'gate';
  const server = { '3d/a': row('3d/a', 4, [NOT_LATEST]), '3d/b': row('3d/b', 6), '3d/c': row('3d/c', 6) };
  const s = setup({
    list: () => ({ latest: 6, datasets: DATASETS }),
    // The answer is what the server held when it was asked, whenever it arrives.
    check: (id) => {
      const answer = reply(server[id]);
      return mode === 'gate' ? new Promise((res) => gates.push(() => res(answer))) : Promise.resolve(answer);
    },
  });
  s.T.tab.mount();
  const running = s.T.run();
  await flush();
  s.T.tab.activate();                       // the check-up is still running
  await flush();
  assert.equal(s.requests.length, 2, 'only the check-up workers asked (PARALLEL = 2)');
  while (gates.length) { gates.shift()(); await flush(); }
  await running;

  // A refresh is in flight for a; the operator presses Run again before it answers.
  s.requests.length = 0;
  s.T.tab.activate();
  await flush();
  assert.deepEqual(s.requests, ['3d/a']);
  const stale = gates.shift();
  mode = 'direct';
  server['3d/a'] = row('3d/a', 6);
  await s.T.run();
  stale();                                  // the old refresh answers late, with the old verdict
  await flush();
  assert.equal(s.T.rows().find((r) => r.id === '3d/a').result.format.version, 6,
    'a late answer of the superseded refresh never overwrites the new check-up');
}

console.log('test_admin_integrity_refresh: OK');
