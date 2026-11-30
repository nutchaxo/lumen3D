// pages-transfer-ui.js: variables are never written when the instance cannot be read,
// and an image already stored under a server-normalised or suffixed name is reused.
// Run: node tests/js/test_audit_f53_pages_transfer_ui.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('same-image')]);
const other = Buffer.concat([png.subarray(0, 8), Buffer.from('other-image')]);
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const S = { files: new Map(), calls: [], instance: { status: 500, body: null } };
globalThis.atob = globalThis.atob || ((s) => Buffer.from(s, 'base64').toString('latin1'));
globalThis.fetch = async (url) => {
  const name = decodeURIComponent(String(url).replace('config/uploads/', ''));
  const f = S.files.get(name);
  return f ? new Response(f, { status: 200 }) : new Response('', { status: 404 });
};

const dir = mkdtempSync(path.join(tmpdir(), 'lumen-ptu-'));
try {
  writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  writeFileSync(path.join(dir, 'shared.js'), [
    "export const API_SITE = 'api/site.php'; export const API_MEDIA = 'api/media.php';",
    'export const t = (k, fb) => fb;',
    'export const apiFetchStatus = async (url, init) => globalThis.__api(url, init);',
  ].join('\n'));
  copyFileSync(path.join(ROOT, 'js/pages/admin/pages-transfer.js'), path.join(dir, 'pages-transfer.js'));
  copyFileSync(path.join(ROOT, 'js/pages/admin/pages-transfer-ui.js'), path.join(dir, 'pages-transfer-ui.js'));
  globalThis.__api = async (url, init) => {
    S.calls.push(url);
    if (url.includes('api/media.php?action=list')) return { ok: true, data: { files: [...S.files].map(([name, b]) => ({ name, size: b.length })) } };
    if (url.includes('api/media.php?action=upload')) { const b = JSON.parse(init.body); S.files.set('up-' + b.filename, Buffer.from(b.data, 'base64')); return { ok: true, data: { url: 'config/uploads/up-' + b.filename } }; }
    if (url.includes('action=get&doc=instance')) return S.instance.status === 200 ? { ok: true, data: S.instance.body } : { ok: false, data: null };
    return { ok: true, data: {} };
  };
  const ui = await import(pathToFileURL(path.join(dir, 'pages-transfer-ui.js')).href);

  // A4-1: unreadable instance, nothing is written.
  const inst = { variables: { keep: 'site' } };
  let saved = 0;
  const notes = [];
  const bundle = { variables: { keep: 'file', other: 'x' } };
  const pagesIn = [{ draft: { sections: [{ text: '{keep} {other}' }] } }];
  await ui.importVariables({ instance: () => inst, saveInstancePaths: async () => { saved++; return true; } }, bundle, pagesIn, () => {}, notes);
  assert.equal(saved, 0);
  assert.deepEqual(inst.variables, { keep: 'site' });
  assert.equal(notes.length, 1);
  S.instance = { status: 200, body: { variables: { keep: 'site', fresh: 'f' } } };
  await ui.importVariables({ instance: () => inst, saveInstancePaths: async () => { saved++; return true; } }, bundle, pagesIn, () => {}, []);
  assert.equal(saved, 1);
  assert.deepEqual(inst.variables, { keep: 'site', fresh: 'f', other: 'x' });

  // A4-2: same bytes under logo-1.png, other bytes under logo.png.
  S.files.set('logo.png', other); S.files.set('logo-1.png', png); S.files.set('photo.jpg', jpg);
  const mbundle = { media: [
    { name: 'logo.png', data: png.toString('base64') },
    { name: 'Photo.JPEG', data: jpg.toString('base64') },
  ] };
  const refs = [{ a: 'config/uploads/logo.png', b: 'config/uploads/Photo.JPEG' }];
  const renames = await ui.importMedia(mbundle, refs, () => {}, []);
  assert.ok(!S.calls.some((c) => c.includes('action=upload')), 'nothing uploaded');
  assert.equal(renames.get('logo.png'), 'logo-1.png');
  assert.equal(renames.get('Photo.JPEG'), 'photo.jpg');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log('ok');
