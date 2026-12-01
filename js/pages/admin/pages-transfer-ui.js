/**
 * Admin SPA — page import / export, the requests shared by the Import / export tab
 * ================================================================================
 * The tab (tab-pages-io.js) owns the dialogs, the verification report and the version
 * writes; what stays here is what talks to the media library and to the page variables:
 *   - readLibraryFile / download   a library image as base64, a file saved by the browser;
 *   - importMedia                  api/media.php upload (an identical file already there is
 *                                  reused; a different one gets the name the server picks,
 *                                  and the pages follow);
 *   - importVariables              instance.json `variables`, absent ones only (merge write).
 */

'use strict';

import { API_SITE, API_MEDIA, t, apiFetchStatus } from './shared.js';
import { collectMediaRefs, collectTokens, planMedia, planVariables } from './pages-transfer.js';

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function readLibraryFile(name) {
  try {
    const res = await fetch(`config/uploads/${encodeURIComponent(name)}`, { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return { blob, data: await blobToBase64(blob) };
  } catch (_) { return null; }
}

export function download(text, fileName) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function postJson(url, body) {
  return apiFetchStatus(url, { method: 'POST', body: JSON.stringify(body == null ? {} : body) });
}

function base64Size(b64) {
  const clean = String(b64).replace(/^data:[^,]*,/, '');
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.floor(clean.length * 3 / 4) - pad;
}

// The stem and extension api/media.php would store `name` under: lowercase stem,
// runs of other characters folded to '-', stem cut to 60, extension proved by the bytes.
function serverMediaName(name, b64) {
  const base = String(name).replace(/\\/g, '/').split('/').pop();
  const dot = base.lastIndexOf('.');
  if (dot < 0) return null;
  let stem = base.slice(0, dot).replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase().replace(/^-+|-+$/g, '');
  if (!stem) stem = 'image';
  let head;
  try { head = atob(String(b64).replace(/^data:[^,]*,/, '').slice(0, 24)); } catch (_) { return null; }
  const at = (i, n) => head.substr(i, n);
  let ext = null;
  if (at(0, 4) === 'RIFF' && at(8, 4) === 'WEBP') ext = 'webp';
  else if (at(0, 8) === '\x89PNG\r\n\x1a\n') ext = 'png';
  else if (at(0, 3) === '\xff\xd8\xff') ext = 'jpg';
  else if (at(0, 6) === 'GIF87a' || at(0, 6) === 'GIF89a') ext = 'gif';
  else if (at(4, 4) === 'ftyp' && (at(8, 4) === 'avif' || at(8, 4) === 'avis')) ext = 'avif';
  if (!ext) ext = base.slice(dot + 1).toLowerCase();
  return { stem: stem.slice(0, 60), ext };
}

/**
 * The images the pages use, written to the media library: an identical file already
 * there is reused, a different one gets the name the server picks. → Map oldName → newName
 * (the pages follow); what could not be written is added to `notes`.
 */
export async function importMedia(bundle, pagesIn, say, notes) {
  const wanted = new Set(collectMediaRefs(pagesIn));
  const mediaIn = Object.assign({}, bundle, { media: bundle.media.filter((m) => wanted.has(m.name)) });
  const renames = new Map();
  if (mediaIn.media.length) {
    const lib = await postJson(`${API_MEDIA}?action=list`, {});
    const files = lib.ok && lib.data && Array.isArray(lib.data.files) ? lib.data.files : [];
    const library = new Map();
    const stored = new Map();   // bundle name → library file holding the same bytes
    for (const m of mediaIn.media) {
      const target = serverMediaName(m.name, m.data);
      if (!target) continue;
      const size = base64Size(m.data);
      const rx = new RegExp('^' + target.stem + '(-\\d+)?\\.' + target.ext + '$');
      for (const f of files) {
        if (!f || typeof f.name !== 'string' || !rx.test(f.name)) continue;
        if (typeof f.size === 'number' && f.size !== size) continue;
        const cur = await readLibraryFile(f.name);
        if (cur && cur.data === m.data) { stored.set(m.name, f.name); break; }
      }
      library.set(m.name, { sameBytes: stored.has(m.name) });
    }
    const mp = planMedia(mediaIn, library);
    for (const name of mp.reuse) {
      const found = stored.get(name);
      if (found && found !== name) renames.set(name, found);
    }
    for (let i = 0; i < mp.upload.length; i++) {
      const m = mp.upload[i];
      say(t('pages.xfer.uploadingMedia', 'Images… {n}/{total}').replace('{n}', i + 1).replace('{total}', mp.upload.length));
      const r = await postJson(`${API_MEDIA}?action=upload`, { filename: m.name, data: m.data });
      const url = r.ok && r.data && typeof r.data.url === 'string' ? r.data.url : '';
      const name = url.startsWith('config/uploads/') ? url.slice('config/uploads/'.length) : '';
      if (!name) { notes.push(t('pages.xfer.mediaFailed', 'Image non importée : {name}').replace('{name}', m.name)); continue; }
      if (name !== m.name) renames.set(m.name, name);
    }
  }
  return renames;
}

/**
 * The fixed page variables the pages use, merged into instance.variables (absent
 * ones only; a different value already set is kept and reported in `notes`).
 * ctx = { instance(), saveInstancePaths(paths) }
 */
export async function importVariables(ctx, bundle, pagesIn, say, notes) {
  if (!Object.keys(bundle.variables).length) return;
  say(t('pages.xfer.savingVars', 'Variables de page…'));
  const read = await apiFetchStatus(`${API_SITE}?action=get&doc=instance`);
  if (!read.ok || !isObj(read.data)) {
    notes.push(t('pages.xfer.varsUnread', 'Les variables de page n\'ont pas pu être lues ; aucune n\'a été importée.'));
    return;
  }
  const stored = isObj(read.data.variables) ? read.data.variables : {};
  const used = new Set(collectTokens(pagesIn));
  const vp = planVariables({ variables: Object.fromEntries(Object.entries(bundle.variables).filter(([k]) => used.has(k))) }, stored);
  if (Object.keys(vp.add).length) {
    const inst = ctx.instance();
    if (!isObj(inst.variables)) inst.variables = {};
    inst.variables = Object.assign({}, stored, vp.add);
    if (!(await ctx.saveInstancePaths(['variables']))) notes.push(t('pages.xfer.varsFailed', 'Les variables de page n\'ont pas pu être enregistrées.'));
  }
  if (vp.conflicts.length) notes.push(t('pages.xfer.varsKept', 'Variables déjà définies ici, gardées telles quelles : {list}').replace('{list}', vp.conflicts.join(', ')));
}
