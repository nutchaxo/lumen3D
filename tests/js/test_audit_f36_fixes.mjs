// I18n boot/switch races.
// Run: node tests/js/test_audit_f36_fixes.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }
function make({ saved = null, holdFr = false }) {
  const store = saved ? { 'iribhm-lang': saved } : {};
  const fr = deferred(); if (!holdFr) fr.resolve();
  const data = { en: { app: { title: 'Platform' } }, fr: { app: { title: 'Plateforme' } } };
  const fetchMock = async (url) => {
    if (url === 'api/languages.php' || url === 'api/languages') return { ok: true, status: 200, json: async () => ({ languages: ['en', 'fr'] }) };
    const m = url.match(/^\.\/lang\/([a-z]{2,3})\.json$/);
    if (m && data[m[1]]) { if (m[1] === 'fr') await fr.promise; return { ok: true, status: 200, json: async () => structuredClone(data[m[1]]) }; }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const I18n = loadModule('js/core/i18n.js', 'I18n', {
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
    navigator: { language: 'en-US' }, window: { location: { pathname: '/index.html' } },
    document: { documentElement: { setAttribute() {} }, querySelectorAll: () => [] },
    fetch: fetchMock, console: { ...console, warn() {} },
  });
  return { I18n, store, release: () => fr.resolve() };
}

// fr then en while fr is loading: en wins and is stored.
{
  const { I18n, store, release } = make({ holdFr: true });
  await I18n.init();
  const p1 = I18n.setLanguage('fr');
  const p2 = I18n.setLanguage('en');
  release(); await Promise.all([p1, p2]);
  assert.equal(I18n.getLanguage(), 'en');
  assert.equal(I18n.t('app.title'), 'Platform');
  assert.notEqual(store['iribhm-lang'], 'fr');
}

// Boot loading a saved fr, setLanguage('en') (same locale) meanwhile: the DOM still ends translated.
{
  const { I18n, release } = make({ saved: 'fr', holdFr: true });
  const booting = I18n.init();
  await I18n.setLanguage('en');
  release(); await booting;
  assert.ok(['en', 'fr'].includes(I18n.getLanguage()));
  assert.ok(I18n.t('app.title') === 'Platform' || I18n.t('app.title') === 'Plateforme', 'translations set after a superseded boot');
}
console.log('OK');
