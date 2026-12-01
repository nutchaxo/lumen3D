// Page editor (tab-pages.js), run against the real file with a scripted server:
//   * a 200 answer that is not JSON never opens a page blank (nothing is saved over the real draft),
//   * saving the Variables sends this tab's own changes onto the server's map, not its stale snapshot,
//   * a new page refreshes the list first and asks the server to refuse an existing file,
//   * leaving the dedicated editor tab writes the pending draft before closing,
//   * a stale-revision answer is a conflict of its own, resolved against the server's revision.
//
// Run: node tests/js/test_audit_f24_pages_editor.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

function load() {
  let src = readFileSync(path.join(ROOT, 'js/pages/admin/tab-pages.js'), 'utf8')
    .replace(/^import\s[^;]*;/gm, '')
    .replace(/^export\s+(function|const|let|class)/gm, '$1');

  let now = 0, nextId = 1;
  const timers = new Map();
  const st = (fn, ms) => { const id = nextId++; timers.set(id, { at: now + (ms || 0), fn }); return id; };
  const ct = (id) => { timers.delete(id); };
  const flush = async () => { for (let i = 0; i < 50; i++) await Promise.resolve(); };
  async function advance(ms) {
    const end = now + ms;
    for (;;) {
      await flush();
      let next = null;
      for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next.t.at)) next = { id, t };
      if (!next) break;
      timers.delete(next.id); now = Math.max(now, next.t.at); next.t.fn();
    }
    now = end; await flush();
  }

  const server = { docs: new Map(), revs: new Map(), log: [], htmlFor: new Set(), existing: new Set() };
  const revOf = (doc) => `r${server.revs.get(doc) || 0}`;
  const bump = (doc) => server.revs.set(doc, (server.revs.get(doc) || 0) + 1);
  server.touch = bump;
  async function apiFetchStatus(url, opts = {}) {
    const u = new URL(url, 'http://h/');
    const action = u.searchParams.get('action'), doc = u.searchParams.get('doc') || u.searchParams.get('slug');
    const rev = u.searchParams.get('rev'), create = u.searchParams.get('create');
    if (url.startsWith('api/page-versions.php')) {
      server.log.push({ action: 'version_' + action, doc, body: JSON.parse(opts.body) });
      return { ok: true, status: 200, data: { ok: true }, rev: null };
    }
    if (action === 'get') {
      server.log.push({ action: 'get', doc, at: server.log.length });
      if (server.htmlFor.has(doc)) return { ok: true, status: 200, data: null, rev: null };
      const d = server.docs.get(doc);
      return { ok: true, status: 200, data: d ? JSON.parse(JSON.stringify(d)) : {}, rev: revOf(doc) };
    }
    if (action === 'save_draft') {
      const body = JSON.parse(opts.body);
      server.log.push({ action, doc, body, rev });
      if (rev && rev !== revOf(doc)) return { ok: false, status: 409, data: { error: 'stale', rev: revOf(doc) } };
      const d = server.docs.get(doc) || {};
      d.draft = body.draft;
      server.docs.set(doc, d);
      bump(doc);
      return { ok: true, status: 200, data: { ok: true, rev: revOf(doc) } };
    }
    if (action === 'save') {
      const m = u.searchParams.get('merge');
      server.log.push({ action, doc, body: JSON.parse(opts.body), merge: m, create });
      if (server.hold && doc === 'instance') { const h = server.hold; await h.gate; }
      if (create && server.docs.has(doc)) return { ok: false, status: 409, data: { error: 'exists' } };
      server.docs.set(doc, JSON.parse(opts.body));
      bump(doc);
      return { ok: true, status: 200, data: { ok: true, rev: revOf(doc) } };
    }
    return { ok: true, status: 200, data: {} };
  }

  const nodes = {};
  const mkEl = (id) => (id === 'pages-frame' ? (nodes[id] ||= { id, contentWindow: { postMessage() {} }, style: {} }) : null);
  const confirms = [];
  let closed = 0;
  const sandbox = {
    console: { ...console, error() {} }, JSON, Math, Number, Array, Object, String, Boolean, Date, Promise, Map, Set, URL, Error, RegExp,
    setTimeout: st, clearTimeout: ct, encodeURIComponent, parseInt, parseFloat, isNaN, Infinity,
    API_SITE: 'api/site.php', I18n: null, Utils: null,
    t: (_k, d) => d ?? '', escHtml: (v) => String(v ?? ''),
    apiFetch: async (url) => { const r = await apiFetchStatus(url); return r.ok ? r.data : null; },
    apiFetchStatus,
    addPageVersion: async (slug, body) => {
      const r = await apiFetchStatus(`api/page-versions.php?action=add&slug=${slug}`, { method: 'POST', body: JSON.stringify(body) });
      return r.ok ? { ok: true, status: r.status, data: r.data, error: '' } : { ok: false, status: r.status, data: null, error: 'x' };
    },
    pageVersionErrorText: () => 'history',
    toast: (m, k) => { sandbox.__toasts.push([m, k]); },
    el: (id) => mkEl(id),
    refreshIcons() {},
    setUnsaved() {}, registerDirtyGuard() {},
    renderFields() {}, renderGroups() {}, renderTranslatePanel() {}, renderVariablesPanel() {},
    document: { querySelector: () => ({}), createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), getElementById: () => null },
    window: { addEventListener() {}, open: () => null, close() { closed++; } },
    location: { origin: 'http://h', search: '', href: '' },
    navigator: { onLine: true },
    history: { replaceState() {} },
    confirm: (m) => { confirms.push(m); return sandbox.__confirmAnswer; },
    prompt: () => sandbox.__promptAnswer,
    BroadcastChannel: undefined,
    InstanceConfig: undefined, PageTemplates: undefined, PageBackground: undefined, PageRenderer: undefined,
    __toasts: [], __confirmAnswer: true, __promptAnswer: 'x',
  };
  src += `
;globalThis.__T = {
  state: () => ({ slug: _slug, sections: _sections, dirty: _dirty, loadFailed: _loadFailed, lockedOut: _lockedOut, conflict: _conflict, rev: _rev }),
  setSections(s) { _sections = s; },
  setInstance(i) { _instance = i; _snapshotOwned(); },
  instance: () => _instance,
  setEditorOnly(v) { _editorOnly = v; },
  selectPage, _afterMutate, _onChipClick, _persistDraft, exitEditor, newPage, revert, _saveInstanceDoc, _saveGradPresets, _hasTemplateFor, _requestAutosave,
  _runAutosave, _sanitizeSections,
};
`;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(src, ctx, { filename: 'tab-pages.js' });
  return { T: ctx.__T, server, advance, sandbox, confirms, flush, closed: () => closed };
}

const sec = (id, text) => [{ id, props: {}, columns: [{ id: id + 'c', width: 12, props: {}, widgets: [{ id: id + 'w', type: 'heading', text: { en: text }, props: {} }] }] }];

// ── 1. A non-JSON 200 never opens as a blank page nor saves over the draft ─
{
  const { T, server, advance } = load();
  server.htmlFor.add('pages/home');
  await T.selectPage('home');
  assert.equal(T.state().loadFailed, true, 'an unreadable answer blocks saving');
  assert.equal(T.state().sections.length, 0, 'no starter template is seeded over an unreadable page');
  T.setSections(sec('s1', 'edit'));
  T._afterMutate();
  await advance(1300);
  assert.equal(server.log.filter((l) => l.action === 'save_draft').length, 0, 'no save_draft is sent');
  // A readable page afterwards works again.
  server.htmlFor.clear();
  server.docs.set('pages/a', { draft: { sections: sec('d1', 'x') } });
  await T.selectPage('a');
  assert.equal(T.state().loadFailed, false);
}
{
  // On a page already open, an unreadable answer keeps it.
  const { T, server, sandbox } = load();
  server.docs.set('pages/a', { draft: { sections: sec('d1', 'x') } });
  await T.selectPage('a');
  server.htmlFor.add('pages/b');
  await T.selectPage('b');
  assert.equal(T.state().slug, 'a', 'the previous page stays');
  assert.ok(sandbox.__toasts.some(([, k]) => k === 'error'));
}

// ── 2. Variables: this tab's own changes land on the server's current map ─
{
  const { T, server } = load();
  server.docs.set('instance', { brand: 'Lab', variables: { a: '1', b: '2', c: '3' }, editor: { x: 1 } });
  T.setInstance({ variables: { a: '1', b: '2' } });
  const vars = T.instance().variables;
  vars.a = 'A2'; delete vars.b;
  assert.equal(await T._saveInstanceDoc(), true);
  const w = server.log.filter((l) => l.action === 'save' && l.doc === 'instance').pop();
  assert.deepEqual(w.body.variables, { a: 'A2', c: '3' }, 'c, added elsewhere, survives; b is deleted; a is changed');
  assert.equal(w.merge, 'variables', 'only the variables key is merged');
  assert.equal(T.instance().variables, vars, 'the object the panel holds is kept');
}

// ── 3. Gradient presets: a preset added elsewhere survives ─
{
  const { T, server } = load();
  server.docs.set('instance', { editor: { gradientPresets: [{ n: 1 }, { n: 2 }] } });
  T.setInstance({ editor: { gradientPresets: [{ n: 1 }] } });
  await T._saveGradPresets([{ n: 1 }, { n: 3 }]);
  const w = server.log.filter((l) => l.action === 'save' && l.doc === 'instance').pop();
  assert.equal(w.merge, 'editor.gradientPresets');
  assert.deepEqual(w.body.editor.gradientPresets, [{ n: 1 }, { n: 2 }, { n: 3 }]);
}

// ── 4. New page: the list is refreshed first and create=1 is sent ─
{
  const { T, server, sandbox } = load();
  server.docs.set('instance', { nav: { customPages: [{ slug: 'team', label: { en: 'Team' }, show: true }] } });
  T.setInstance({});
  sandbox.__promptAnswer = 'team';
  await T.newPage();
  assert.equal(server.log.filter((l) => l.doc === 'pages/team').length, 0, 'an existing page found on the server is not recreated');
  server.docs.set('instance', {});
  server.docs.set('pages/news', { published: { sections: sec('p', 'live') } });
  sandbox.__promptAnswer = 'news';
  T.setInstance({});
  await T.newPage();
  const w = server.log.filter((l) => l.doc === 'pages/news');
  assert.equal(w.length, 1);
  assert.equal(w[0].create, '1', 'create=1 is sent');
  assert.equal(server.docs.get('pages/news').published.sections[0].id, 'p', 'the existing page is untouched');
}

// ── 5. Starter-template flag is a constant ─
{
  const { T } = load();
  assert.equal(T._hasTemplateFor('home'), true);
  assert.equal(T._hasTemplateFor('about'), true);
  assert.equal(T._hasTemplateFor('team'), false);
}

// ── 6. Quitting the editor tab flushes the pending autosave first ─
{
  const { T, server, advance, confirms, closed } = load();
  server.docs.set('pages/a', { draft: { sections: sec('d1', 'x') } });
  await T.selectPage('a');
  T.setEditorOnly(true);
  T.setSections(sec('d2', 'edit'));
  T._afterMutate();
  await advance(100);                      // inside the debounce window
  assert.equal(server.log.filter((l) => l.action === 'save_draft').length, 0);
  await T.exitEditor();
  await advance(10);
  assert.equal(server.log.filter((l) => l.action === 'save_draft').length, 1, 'one save before closing');
  assert.equal(server.docs.get('pages/a').draft.sections[0].id, 'd2');
  assert.equal(confirms.length, 0, 'no question when the save worked');
  assert.equal(closed(), 1);
}
{
  // A failing save asks, and a refusal keeps the tab open.
  const { T, server, sandbox, confirms, closed } = load();
  server.docs.set('pages/a', { draft: { sections: sec('d1', 'x') } });
  await T.selectPage('a');
  T.setEditorOnly(true);
  T.setSections(sec('d2', 'edit'));
  T._afterMutate();
  server.touch('pages/a');                  // the save will be a stale 409
  sandbox.__confirmAnswer = false;
  await T.exitEditor();
  assert.equal(confirms.length, 1);
  assert.equal(closed(), 0, 'the tab stays open');
}

// ── 7. A 409 is a conflict: overwrite files the server copy and uses the server revision ─
{
  const { T, server, advance, sandbox } = load();
  server.docs.set('pages/a', { title: { en: 'A' }, published: { sections: sec('p1', 'p') }, draft: { sections: sec('d1', 'x') } });
  await T.selectPage('a');
  T.setSections(sec('d2', 'mine'));
  server.docs.get('pages/a').draft = { sections: sec('other', 'theirs') };
  server.touch('pages/a');                  // written elsewhere
  T._afterMutate();
  await advance(1300);
  assert.equal(T.state().lockedOut, true);
  assert.equal(T.state().conflict, true, 'a stale answer is a conflict, not an open tab');
  sandbox.__confirmAnswer = true;
  T._onChipClick();
  await advance(50);
  const ver = server.log.find((l) => l.action === 'version_add');
  assert.ok(ver, 'the server copy is filed in the history');
  assert.equal(ver.body.origin, 'auto');
  assert.equal(ver.body.content.draft.sections[0].id, 'other');
  const drafts = server.log.filter((l) => l.action === 'save_draft');
  const last = drafts[drafts.length - 1];
  assert.ok(last.rev, 'the overwrite still carries a revision');
  assert.equal(server.docs.get('pages/a').draft.sections[0].id, 'd2');
  assert.equal(T.state().conflict, false);
}
{
  // Declining the overwrite and accepting a reload takes the server's version.
  const { T, server, advance, sandbox } = load();
  server.docs.set('pages/a', { draft: { sections: sec('d1', 'x') } });
  await T.selectPage('a');
  T.setSections(sec('d2', 'mine'));
  server.docs.get('pages/a').draft = { sections: sec('other', 'theirs') };
  server.touch('pages/a');
  T._afterMutate();
  await advance(1300);
  let n = 0;
  sandbox.confirm = () => (++n === 2);      // refuse the overwrite, accept the reload
  T._onChipClick();
  await advance(50);
  assert.equal(T.state().sections[0].id, 'other');
  assert.equal(T.state().conflict, false);
}

// ── 8. Two variable saves while the first answer is held: serialized, the second carries the edit ─
{
  const { T, server, flush } = load();
  server.docs.set('instance', { variables: { a: '1' } });
  T.setInstance({ variables: { a: '1' } });
  const vars = T.instance().variables;
  let release;
  server.hold = { gate: new Promise((r) => { release = r; }) };
  vars.a = 'first';
  const p1 = T._saveInstanceDoc();
  await flush();
  vars.a = 'second';                       // typed while the first POST is in flight
  const p2 = T._saveInstanceDoc();
  await flush();
  assert.equal(server.log.filter((l) => l.action === 'save').length, 1, 'the second save waits for the first');
  assert.equal(server.log.filter((l) => l.action === 'get').length, 1, 'and does not read the server yet');
  server.hold = null; release();
  assert.equal(await p1, true);
  assert.equal(await p2, true);
  const posts = server.log.filter((l) => l.action === 'save');
  assert.equal(posts.length, 2);
  assert.equal(posts[0].body.variables.a, 'first');
  assert.equal(posts[1].body.variables.a, 'second', 'the edit typed meanwhile is sent');
  const seq = server.log.filter((l) => l.doc === 'instance').map((l) => l.action);
  assert.deepEqual(seq, ['get', 'save', 'get', 'save'], 'the first GET/POST pair ends before the second GET');
  assert.equal(server.docs.get('instance').variables.a, 'second');
}

// ── 9. A failed instance read raises one error toast of its own (the caller's), not two ─
{
  const { T, server, sandbox } = load();
  server.htmlFor.add('instance');
  T.setInstance({ variables: { a: '1' } });
  assert.equal(await T._saveInstanceDoc(), false);
  assert.equal(sandbox.__toasts.length, 0, 'the caller reports the failure');
}

// ── 10. Stored empty objects (PHP `[]`) inside props and text stay editable ─
{
  const { T } = load();
  const out = T._sanitizeSections([{ id: 's', columns: [{ id: 'c', widgets: [
    { id: 'w1', type: 'heading', text: [], props: { style: { hover: [] }, items: [], cta2: [] } },
    { id: 'w2', type: 'heading', text: { en: { sub: [] } }, props: {} },
  ] }] }]);
  const [w1, w2] = out[0].columns[0].widgets;
  assert.ok(!Array.isArray(w1.text));
  w1.text.fr = 'x'; w1.props.style.hover.color = 'red'; w1.props.cta2.label = 'L';
  w2.text.en.sub.k = 'v';
  const back = JSON.parse(JSON.stringify(out));
  const [b1, b2] = back[0].columns[0].widgets;
  assert.equal(b1.text.fr, 'x');
  assert.equal(b1.props.style.hover.color, 'red');
  assert.equal(b1.props.cta2.label, 'L');
  assert.equal(b2.text.en.sub.k, 'v');
  assert.ok(Array.isArray(b1.props.items), 'a real list stays a list');
}

console.log('ok test_audit_f24_pages_editor');
