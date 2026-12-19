// Plugin changelogs and the custom-plugin upload, as the admin panel draws and sends them
// (js/pages/admin/plugin-update.js): the notes of an update are folded per version and
// everything in them is escaped, the upload goes out as the raw zip with the CSRF header,
// every refusal has a sentence, and every new string exists in the four locales.
//
// Run: node tests/js/test_plugin_notes_ui.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

const calls = [];
globalThis.window = { addEventListener() {}, location: { origin: 'http://h' } };
globalThis.document = { title: 'Admin', getElementById: () => null, addEventListener() {}, querySelector: () => null };
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init });
  return { ok: true, status: 200, headers: { get: () => null }, text: async () => '{"ok":true,"path":"tools/p"}' };
};

const mod = await import(pathToFileURL(path.join(ROOT, 'js/pages/admin/plugin-update.js')).href);
const { notesHtml, updateNotesHtml, uploadPluginFile, uploadErrorText, fill, fetchPluginChangelog, fmtDate, placementLabel, PLACEMENTS, runPluginUpdates, pluginUpdateErrorText } = mod;

// ── Description block: the intro is optional (the marketplace page already shows it) ───
{
  const { descriptionHtml, logoHtml } = mod;
  const p = { description: '', sections: [{ title: 'T', text: 'B', image: null }], images: [], imageCaptions: [] };
  assert.match(descriptionHtml(p), /plg-intro/, 'the intro stands in when asked for');
  assert.doesNotMatch(descriptionHtml(p, { intro: false }), /plg-intro|Aucune description|No description/, 'no empty-description sentence above a described plugin');
  assert.match(descriptionHtml(p, { intro: false }), /<h4>T<\/h4>/);
  assert.match(logoHtml({ logo: 'js/x.png' }), /<img class="plg-logo plg-logo-sm"/);
  assert.match(logoHtml({ icon: 'ruler' }, 'lg'), /data-lucide="ruler"/);
}

// ── notes: folded per version, escaped ────────────────────────────────────────
{
  assert.equal(notesHtml([]), '');
  assert.equal(notesHtml(null), '');
  const html = notesHtml([
    { version: '1.2.0', notes: '- **New**: a <script>alert(1)</script> thing' },
    { version: '1.1.0', notes: '- **Old**: x' },
  ]);
  assert.equal((html.match(/<details/g) || []).length, 2, 'one fold per version');
  assert.equal((html.match(/<details class="adm-pnotes-v" open>/g) || []).length, 1, 'only the newest is open');
  assert.ok(html.indexOf('v1.2.0') < html.indexOf('v1.1.0'), 'the order given is kept');
  assert.ok(!html.includes('<script>'), 'markup in the notes is shown as text');
  assert.match(html, /&lt;script&gt;/);
  assert.ok(!notesHtml([{ version: '<b>1</b>', notes: 'n' }], { openFirst: false }).includes('<b>'), 'a version string is escaped');
  assert.ok(!notesHtml([{ version: '1.0.0', notes: 'n' }], { openFirst: false }).includes(' open'));
}

// ── "what's new" of a catalog entry ───────────────────────────────────────────
{
  assert.equal(updateNotesHtml(null), '');
  assert.equal(updateNotesHtml({ notes: [] }), '');
  assert.equal(updateNotesHtml({ id: 'p' }), '');
  const behind = updateNotesHtml({ installed: true, notes: [{ version: '1.1.0', notes: 'b' }, { version: '1.2.0', notes: 'c' }] });
  assert.match(behind, /Nouveautés \(2\)/);
  const fresh = updateNotesHtml({ installed: false, notes: [{ version: '1.0.0', notes: 'a' }] });
  assert.match(fresh, /Dernière version \(1\)/);
}

// ── dates, places, error sentences ────────────────────────────────────────────
{
  assert.match(fmtDate('2026-12-04'), /2026/);
  assert.match(fmtDate('2026-12-04T10:00:00Z'), /2026/, 'a full stamp reads as its day');
  assert.equal(fmtDate('soon'), '');
  assert.equal(fmtDate(null), '');
  assert.deepEqual(PLACEMENTS.map((p) => p.key), ['tools', 'channels', 'shaders', 'studio']);
  assert.match(placementLabel('studio'), /Studio/);
  assert.equal(placementLabel('weird'), 'weird');
  assert.match(notesHtml([{ version: '1.0.0', date: '2026-12-04', notes: 'x' }]), /1\.0\.0.*adm-pnotes-date.*2026/s, 'the date of a version is shown beside it');
  assert.ok(!notesHtml([{ version: '1.0.0', date: null, notes: 'x' }]).includes('adm-pnotes-date'));
  for (const code of ['other_source', 'unknown_source', 'no_hash', 'no_asset', 'already_installed']) {
    assert.ok(pluginUpdateErrorText(code, {}) && !pluginUpdateErrorText(code, {}).includes(`(${code})`), `${code} has a sentence`);
  }
}

// ── an update of a third-party plugin: its source travels, no password is asked ─
{
  calls.length = 0;
  const r = await runPluginUpdates([{ id: 'p', source: 's-abc' }]);
  assert.equal(r.done, 1);
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual([body.id, body.source, body.password], ['p', 's-abc', null]);
  assert.match(calls[0].url, /action=update_plugin/);
}

// ── fill ──────────────────────────────────────────────────────────────────────
assert.equal(fill('{a} then {b} then {a}', { a: 1, b: 'x' }), '1 then x then 1');
assert.equal(fill('no fields', {}), 'no fields');
assert.equal(fill('{gone}', { gone: null }), '?');

// ── upload: the raw zip, JSON content type replaced, CSRF kept ────────────────
{
  calls.length = 0;
  const file = { name: 'p.zip', size: 4 };
  const r = await uploadPluginFile(file);
  assert.equal(r.ok, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /api\/admin\.php\?action=upload_plugin$/);
  assert.match(calls[0].url, /action=upload_plugin$/);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.body, file, 'the file is the body, not JSON');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/zip');
  await uploadPluginFile(file, { replace: true });
  assert.match(calls[1].url, /action=upload_plugin&replace=1$/);
  await fetchPluginChangelog('tools/a b');
  assert.match(calls[2].url, /action=plugin_changelog&path=tools%2Fa%20b$/);
}

// ── every refusal has a sentence, none leaks a raw code alone ─────────────────
{
  const text = (status, data) => uploadErrorText({ ok: false, status, data });
  assert.match(text(413, { error: 'too_large', limit: 8388608 }), /8 Mo/);
  assert.match(text(413, { error: 'body_too_large', limit: 8388608 }), /8 Mo/);
  assert.match(text(413, null), /trop volumineux/);
  assert.match(text(400, { error: 'not_a_zip' }), /\.zip/);
  assert.match(text(422, { error: 'bad_package', detail: 'plugin.json id' }), /plugin\.json id/);
  assert.match(text(422, { error: 'unsupported_placement', placement: 'widgets' }), /widgets/);
  assert.match(text(409, { error: 'bundled_plugin' }), /livré avec la plateforme/);
  assert.match(text(409, { error: 'plugin_busy' }), /déjà en cours/);
  assert.match(text(400, { error: 'empty_body' }), /vide/);
  assert.match(text(409, { error: 'stale_server_code', codeVersion: '1.0.0', filesVersion: '1.1.0' }), /1\.1\.0/);
  assert.match(text(500, { error: 'weird' }), /\(weird\)/);
}

// ── the four locales carry every string the panel uses ────────────────────────
{
  const keys = ['pluginWhatsNew', 'pluginLatestNotes', 'pluginNotes', 'pluginNotesError', 'pluginNotesNone',
    'pluginUploadTitle', 'pluginUploadHint', 'pluginUploadChoose', 'pluginUploadDrop', 'pluginUploading',
    'pluginUploadReplace', 'pluginUploaded', 'pluginUploadedReady', 'pluginUploadTooLarge', 'pluginUploadNotZip',
    'pluginUploadBadPackage', 'pluginUploadPlacement', 'pluginUploadBundled', 'pluginUploadEmpty', 'pluginUploadFailed'];
  const fields = { pluginUploadReplace: ['path', 'from', 'to'], pluginUploaded: ['name', 'version'],
    pluginUploadedReady: ['name', 'version'], pluginUploadTooLarge: ['mb'], pluginUploadBadPackage: ['detail'],
    pluginUploadPlacement: ['placement'] };
  for (const code of ['en', 'fr', 'es', 'nl']) {
    const admin = JSON.parse(readFileSync(path.join(ROOT, 'lang', `${code}.json`), 'utf8')).admin;
    for (const k of keys) {
      assert.equal(typeof admin[k], 'string', `${code}: admin.${k}`);
      for (const f of fields[k] || []) assert.ok(admin[k].includes(`{${f}}`), `${code}: admin.${k} keeps {${f}}`);
    }
  }
}

// ── the tabs that show the notes call the helpers (a rename cannot orphan them) ─
{
  const read = (f) => readFileSync(path.join(ROOT, 'js/pages/admin', f), 'utf8');
  assert.match(read('tab-plugins.js'), /uploadPluginFile\(file/);
  assert.match(read('tab-plugins.js'), /updateNotesHtml\(upd\)/);
  assert.match(read('plugin-market.js'), /notesHtml\(p\.notes\)/);
  assert.match(read('plugin-market.js'), /marketplace_image|images/);
  assert.match(read('tab-plugins.js'), /openMarket\(root/, 'the Marketplace button opens the marketplace view');
  assert.match(read('tab-updates.js'), /updateNotesHtml\(p\)/);
}

console.log('plugin notes + upload UI: ok');
