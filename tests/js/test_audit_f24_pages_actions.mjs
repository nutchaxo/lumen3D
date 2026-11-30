// Page editor (tab-pages.js) frame actions and revert, run against the real file:
//   * the section toolbar's "add column" works with a section-only selection,
//   * a selection or action naming something that is gone is dropped without throwing,
//   * a failed revert keeps the editor dirty and retries the published copy.
//
// Run: node tests/js/test_audit_f24_pages_actions.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

function load() {
  let src = readFileSync(path.join(ROOT, 'js/pages/admin/tab-pages.js'), 'utf8')
    .replace(/^import\s[^;]*;/gm, '')
    .replace(/^export\s+(function|const|let|class)/gm, '$1');
  let nextId = 1;
  const timers = new Map();
  const st = (fn) => { const id = nextId++; timers.set(id, fn); return id; };
  const ct = (id) => { timers.delete(id); };
  const flush = async () => { for (let i = 0; i < 50; i++) await Promise.resolve(); };
  const server = { saveStatus: 503, saves: [], published: { sections: [] } };
  async function apiFetchStatus(url, opts = {}) {
    const u = new URL(url, 'http://h/');
    const action = u.searchParams.get('action');
    if (action === 'get') return { ok: true, status: 200, data: { published: server.published, draft: { sections: [] } }, rev: 'r1' };
    if (action === 'save_draft') {
      server.saves.push(JSON.parse(opts.body));
      if (server.saveStatus !== 200) return { ok: false, status: server.saveStatus, data: {} };
      return { ok: true, status: 200, data: { ok: true, rev: 'r2' } };
    }
    return { ok: true, status: 200, data: {} };
  }
  const frameWin = { postMessage() {} };
  const frame = { id: 'pages-frame', contentWindow: frameWin, style: {} };
  const sandbox = {
    console: { ...console, error() {} }, JSON, Math, Number, Array, Object, String, Boolean, Date, Promise, Map, Set, URL, Error, RegExp,
    setTimeout: st, clearTimeout: ct, encodeURIComponent, parseInt, parseFloat, isNaN, Infinity,
    API_SITE: 'api/site.php', I18n: null, Utils: null,
    t: (_k, d) => d ?? '', escHtml: (v) => String(v ?? ''),
    apiFetch: async (url) => { const r = await apiFetchStatus(url); return r.ok ? r.data : null; },
    apiFetchStatus, toast: (m, k) => { sandbox.__toasts.push([m, k]); },
    el: (id) => (id === 'pages-frame' ? frame : null),
    refreshIcons() {}, setUnsaved() {}, registerDirtyGuard() {},
    renderFields() {}, renderGroups() {}, renderTranslatePanel() {}, renderVariablesPanel() {},
    document: { querySelector: () => ({}), createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), getElementById: () => null },
    window: { addEventListener() {}, open: () => null, close() {} },
    location: { origin: 'http://h', search: '', href: '' },
    navigator: { onLine: true }, history: { replaceState() {} },
    confirm: () => true, prompt: () => 'x', BroadcastChannel: undefined,
    InstanceConfig: undefined, PageTemplates: undefined, PageBackground: undefined, PageRenderer: undefined,
    __toasts: [],
  };
  src += `
;globalThis.__T = {
  st: () => ({ sections: _sections, sel: _sel, dirty: _dirty, failed: _autosaveFailed }),
  set(s, slug) { _sections = s; _slug = slug || 'team'; _doc = _emptyDoc(); },
  msg: (m) => _onMessage(m), revert, _requestAutosave,
};
`;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(src, ctx, { filename: 'tab-pages.js' });
  return { T: ctx.__T, server, frameWin, flush, timers };
}

const sec = (id) => ({ id, props: {}, columns: [{ id: id + 'c', width: 12, props: {}, widgets: [{ id: id + 'w', type: 'heading', text: { en: 'x' }, props: {} }] }] });
const ev = (frameWin, data) => ({ source: frameWin, origin: 'http://h', data });

{
  const { T, frameWin } = load();
  T.set([sec('a')]);
  T.msg(ev(frameWin, { type: 'LUMEN_EDIT_ACTION', action: 'addColumn', sel: { si: 0 } }));
  assert.equal(T.st().sections[0].columns.length, 2, 'section toolbar adds a column');
  assert.doesNotThrow(() => {
    T.msg(ev(frameWin, { type: 'LUMEN_EDIT_SELECT', sel: { si: 99, ci: 0 } }));
    T.msg(ev(frameWin, { type: 'LUMEN_EDIT_ACTION', action: 'dupSection', sel: { si: 99 } }));
    T.msg(ev(frameWin, { type: 'LUMEN_EDIT_ACTION', action: 'addColumn', sel: { si: 99 } }));
    T.msg(ev(frameWin, { type: 'LUMEN_EDIT_ACTION', action: 'delWidget', sel: { si: 0, ci: 0, wi: 9 } }));
    T.msg(ev(frameWin, { type: 'LUMEN_EDIT_ACTION', action: 'dupWidget', sel: { si: 0, ci: 7, wi: 0 } }));
    T.msg(ev(frameWin, { type: 'LUMEN_EDIT_ACTION', action: 'delColumn', sel: { si: 0, ci: 7 } }));
  });
  assert.equal(T.st().sel, null, 'an out-of-range selection is dropped');
  assert.equal(T.st().sections.length, 1);
  assert.equal(T.st().sections[0].columns[0].widgets.length, 1);
  T.msg(ev(frameWin, { type: 'LUMEN_EDIT_SELECT', sel: { si: 0, ci: 1 } }));
  assert.equal(T.st().sel.ci, 1, 'a valid selection is kept');
}

{
  const { T, server, flush, timers } = load();
  T.set([sec('a')]);
  server.published = { sections: [sec('p')] };
  server.saveStatus = 503;
  await T.revert();
  await flush();
  assert.equal(T.st().sections[0].id, 'p', 'the published copy is shown');
  assert.equal(T.st().dirty, true, 'a failed save leaves the editor dirty');
  assert.ok(timers.size > 0, 'a retry is armed');
  server.saveStatus = 200;
  for (const [id, fn] of [...timers]) { timers.delete(id); fn(); }
  await flush();
  assert.equal(T.st().dirty, false, 'the retry writes the published copy');
  assert.ok(server.saves.length >= 2);
}
console.log('ok');
