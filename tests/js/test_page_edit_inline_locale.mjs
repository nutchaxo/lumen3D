// PageRenderer.setLocale: the edit frame renders in the edit locale, not the UI language.
// Run: node tests/js/test_page_edit_inline_locale.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const R = loadModule('js/core/page-renderer.js', 'PageRenderer', {
  document: {}, window: {}, navigator: {},
  I18n: { getLanguage: () => 'en' },
});
assert.equal(typeof R.setLocale, 'function', 'setLocale exported');
const v = { en: 'Hello', fr: 'Bonjour' };
assert.equal(R.lv(v), 'Hello', 'defaults to the UI language');
R.setLocale('fr');
assert.equal(R.lv(v), 'Bonjour', 'override wins');
R.setLocale('');
assert.equal(R.lv(v), 'Hello', 'empty clears the override');
R.setLocale('fr'); R.setLocale(null);
assert.equal(R.lv(v), 'Hello', 'null clears the override');
console.log('ok');
