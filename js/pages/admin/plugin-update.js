/**
 * Admin SPA — plugin update mechanics, shared by three tabs
 * =========================================================
 * Updating a plugin is offered from wherever the operator happens to be looking
 * at plugins — Mises à jour, Plugins, Catalogue — so the rules live here once
 * instead of in three copies that would drift.
 *
 * The signed catalog (marketplace_catalog) is the single source: the server
 * already resolves `updateAvailable` (a newer version exists AND it declares
 * compatibility with the installed platform) and `updateBlocked` (newer, but this
 * platform is too old). A caller never re-derives either from version strings.
 */

'use strict';

import { API_ADMIN, t, escHtml, apiFetch, apiFetchStatus, toast, askPassword, throttleText } from './shared.js';
import { INSTALL_ERROR_KEYS } from './stale-code.js';
import { renderMarkdown } from './markdown.js';

/** The four places a plugin can live: key = folder, with the label the panel shows. */
export const PLACEMENTS = [
  { key: 'tools',    icon: 'wrench',  labelKey: 'admin.placementTools',    labelDef: "Outils (barre d'outils)" },
  { key: 'channels', icon: 'sliders-horizontal', labelKey: 'admin.placementChannels', labelDef: 'Canaux (par-canal)' },
  { key: 'shaders',  icon: 'layers',  labelKey: 'admin.placementShaders',  labelDef: 'Modes de rendu (shaders)' },
  { key: 'studio',   icon: 'app-window', labelKey: 'admin.placementStudio', labelDef: 'Studio (vues avancées)' },
];

export function placementLabel(key) {
  const p = PLACEMENTS.find((x) => x.key === key);
  return p ? t(p.labelKey, p.labelDef) : String(key || '');
}

/** A date as the operator reads it: `2026-12-04` or a full ISO stamp, in the page language. */
export function fmtDate(iso) {
  if (typeof iso !== 'string') return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  } catch { return `${m[1]}-${m[2]}-${m[3]}`; }
}

let _busy = false;   // module-wide: two tabs must not swap plugin folders at once

export function isBusy() { return _busy; }

/**
 * Run `fn` while holding the module-wide plugin lock, so installs, uninstalls and
 * updates from any tab exclude one another. Resolves { cancelled: true } (with the
 * busy warning) when the lock is taken, else whatever `fn` resolves to.
 */
export async function withPluginLock(fn) {
  if (_busy) {
    toast(t('admin.pluginBusy', 'Une opération sur les plugins est déjà en cours.'), 'warning');
    return { cancelled: true };
  }
  _busy = true;
  try { return await fn(); } finally { _busy = false; }
}

/**
 * Catalog fetch, reshaped for merging into any plugin list.
 * Returns { configured, error, byPath: {'<placement>/<id>': entry}, list: [...] }.
 */
export async function fetchPluginUpdates(sourceId = 'official') {
  const data = await apiFetch(`${API_ADMIN}?action=marketplace_catalog&source=${encodeURIComponent(sourceId)}`);
  if (!data) return { configured: true, error: 'no_response', byPath: {}, list: [] };
  const list = Array.isArray(data.plugins) ? data.plugins : [];
  const byPath = {};
  for (const p of list) {
    if (p.placement && p.id) byPath[`${p.placement}/${p.id}`] = p;
  }
  return { configured: !!data.configured, error: data.error || null, byPath, list };
}

/** A refusal the server explains with fields (stale code, unsupported placement,
 *  bad id) as a translated sentence; never the raw code alone. */
export function installErrorText(err, data) {
  const known = INSTALL_ERROR_KEYS[err];
  if (!known) return '';
  let [key, fields, fallback] = known;
  // A server that cannot name its own version (library older than its entry point)
  // sends null: say "older" rather than print a placeholder.
  if (err === 'stale_server_code' && !(data && data.codeVersion)) {
    key = 'staleServerCodeOlder';
    fallback = 'The server still runs older code than its files (version {filesVersion}). Restart it, or ask the host to clear opcache, before installing plugins.';
  }
  let text = t('mkt.' + key, fallback);
  for (const f of fields) text = text.split('{' + f + '}').join(String((data && data[f]) ?? '?'));
  return text;
}

const BATCH_FATAL = new Set(['bad_password', 'too_many_attempts', 'lockout_store_unavailable',
  'catalog_rollback', 'catalog_fetch_failed', 'marketplace_not_configured', 'stale_server_code']);

export function pluginUpdateErrorText(err, data) {
  const throttled = throttleText(data);
  if (throttled) return throttled;
  if (err === 'catalog_rollback') {
    const rb = (data && data.rollback) || {};
    return t('mkt.rollback',
      `Catalogue refusé : il est plus ancien (n° ${rb.offered ?? '?'}) qu'un catalogue déjà accepté par ce serveur (n° ${rb.seen ?? '?'}). Il pourrait réinstaller des versions de plugins corrigées depuis.`,
      { offered: rb.offered ?? '?', seen: rb.seen ?? '?' });
  }
  const explained = installErrorText(err, data);
  if (explained) return explained;
  const map = {
    bad_password: t('mkt.badPassword', 'Mot de passe incorrect.'),
    not_installed: t('admin.pluginNotInstalled', "Ce plugin n'est plus installé."),
    incompatible: t('admin.pluginUpdateBlocked', 'Nécessite une plateforme plus récente'),
    edition_mismatch: t('admin.pluginEditionMismatch', 'Built for another edition of the platform (official or a fork): it can only be installed with “Force install”.'),
    install_failed: t('admin.pluginUpdateFailed', 'Échec de la mise à jour (vérification échouée).'),
    catalog_fetch_failed: t('mkt.catalogFail', 'Catalogue inaccessible.'),
    already_installed: t('mkt.alreadyInstalled', 'Déjà installé.'),
    other_source: t('admin.pluginOtherSource', "Ce plugin a été installé depuis une autre source : désinstallez-le d'abord."),
    unknown_source: t('admin.mktUnknownSource', "Cette marketplace n'existe plus."),
    no_hash: t('admin.mktNoHash', "Ce catalogue ne donne pas l'empreinte du paquet : installation refusée."),
    no_asset: t('admin.mktNoAsset', "Ce catalogue ne donne pas d'adresse de téléchargement."),
    trust_write_failed: t('admin.err.trustWriteFailed', 'The plugin approval could not be saved. Check that the server can write to its data folder, then try again.'),
  };
  return map[err] || `${t('admin.pluginUpdateFailed', 'Échec de la mise à jour.')} (${err})`;
}

/** A translated sentence with its {name} fields filled, whether or not the
 *  dictionary was loaded (a fallback string is not interpolated by t()). */
export function fill(text, params) {
  let out = String(text);
  for (const [k, v] of Object.entries(params || {})) out = out.split('{' + k + '}').join(String(v ?? '?'));
  return out;
}

/**
 * The plugin's own mark: its logo when it ships one, else the lucide icon it declares.
 * `size` = 'sm' (list rows, cards) | 'lg' (the plugin's page).
 */
export function logoHtml(p, size = 'sm') {
  return p && p.logo
    ? `<img class="plg-logo plg-logo-${size}" src="${escHtml(p.logo)}" alt="" loading="lazy">`
    : `<span class="plg-logo plg-logo-${size} plg-logo-ph"><i data-lucide="${escHtml((p && p.icon) || 'puzzle')}"></i></span>`;
}

/** Plain text → safe HTML: blank-line paragraphs, "- " bullets, **bold**, *italic* and `code`.
 *  Every character is escaped first, so only the tags written here ever reach the DOM. */
export function sectionTextHtml(text) {
  const inline = (s) => escHtml(s)
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
  return String(text || '').split(/\n{2,}/).map((blk) => {
    const lines = blk.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() !== '');
    if (!lines.length) return '';
    if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
      return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-•]\s+/, ''))}</li>`).join('')}</ul>`;
    }
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('');
}

/**
 * The Description block of a plugin page (installed or in a catalog): its short
 * description, then each section = a title, a text and, when it has one, a captioned
 * picture; the pictures no section uses follow as a gallery. `p.images` are same-origin
 * URLs, `p.imageCaptions` their captions, `p.sections` already cleaned by the server.
 */
export function descriptionHtml(p, { intro = true } = {}) {
  const shots = Array.isArray(p.images) ? p.images : [];
  const caps = Array.isArray(p.imageCaptions) ? p.imageCaptions : [];
  const secs = Array.isArray(p.sections) ? p.sections : [];
  const used = new Set(secs.map((s) => s.image).filter((n) => Number.isInteger(n)));
  const fig = (i) => `<figure class="plg-fig"><a href="${escHtml(shots[i])}" target="_blank" rel="noopener"><img src="${escHtml(shots[i])}" alt="${escHtml(caps[i] || '')}" loading="lazy"></a>${caps[i] ? `<figcaption>${escHtml(caps[i])}</figcaption>` : ''}</figure>`;
  const blocks = secs.map((s) => `<section class="plg-sec${Number.isInteger(s.image) && shots[s.image] ? ' has-fig' : ''}">
      <div class="plg-sec-text">${s.title ? `<h4>${escHtml(s.title)}</h4>` : ''}${sectionTextHtml(s.text)}</div>
      ${Number.isInteger(s.image) && shots[s.image] ? fig(s.image) : ''}
    </section>`).join('');
  const rest = shots.map((_s, i) => i).filter((i) => !used.has(i));
  const gallery = rest.length ? `<div class="plg-gallery">${rest.map(fig).join('')}</div>` : '';
  const lead = intro ? `<p class="plg-intro">${escHtml(p.description || t('admin.pluginNoDescription', 'Aucune description.'))}</p>` : '';
  return `${lead}${blocks}${gallery}`;
}

/**
 * The sections of a plugin changelog, newest first, each folded under its version.
 * `items` is [{version, notes}] from the signed catalog entry (`notes`) or from the
 * plugin's own CHANGELOG.md (action plugin_changelog). The notes pass through the
 * panel's Markdown renderer, which escapes everything it prints.
 */
export function notesHtml(items, { openFirst = true } = {}) {
  if (!Array.isArray(items) || !items.length) return '';
  return `<div class="adm-pnotes">${items.map((it, i) =>
    `<details class="adm-pnotes-v"${openFirst && i === 0 ? ' open' : ''}>
       <summary>v${escHtml(it.version)}${fmtDate(it.date) ? ` <span class="adm-pnotes-date">· ${escHtml(fmtDate(it.date))}</span>` : ''}</summary>
       <div class="adm-md">${renderMarkdown(it.notes, { headingShift: 3 })}</div>
     </details>`).join('')}</div>`;
}

/** "What's new" for a catalog entry: every version above the installed one, or the
 *  latest one of a plugin that is not installed yet. Empty when there is nothing to say. */
export function updateNotesHtml(entry) {
  const notes = entry && entry.notes;
  if (!Array.isArray(notes) || !notes.length) return '';
  const label = entry.installed
    ? t('admin.pluginWhatsNew', 'Nouveautés')
    : t('admin.pluginLatestNotes', 'Dernière version');
  return `<details class="adm-pnotes-wrap">
      <summary><i data-lucide="file-text"></i> ${escHtml(label)} (${notes.length})</summary>
      ${notesHtml(notes)}
    </details>`;
}

/** The CHANGELOG.md of an installed plugin: [{version, notes}], [] when it has none, null on failure. */
export async function fetchPluginChangelog(path) {
  const data = await apiFetch(`${API_ADMIN}?action=plugin_changelog&path=${encodeURIComponent(path)}`);
  return data && Array.isArray(data.versions) ? data.versions : null;
}

/**
 * Put a custom plugin on the server from the admin panel (what an operator otherwise
 * does over FTP). The zip travels as the raw body; the plugin lands UNTRUSTED and is
 * approved afterwards from the Plugins tab. Resolves { ok, status, data }.
 */
export function uploadPluginFile(file, { replace = false } = {}) {
  return apiFetchStatus(`${API_ADMIN}?action=upload_plugin${replace ? '&replace=1' : ''}`, {
    method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: file,
  });
}

/** The refusal of an upload as a sentence for the operator. */
export function uploadErrorText(r) {
  const err = r.data?.error || (r.status === 413 ? 'too_large' : 'error');
  const explained = installErrorText(err, r.data);
  if (explained) return explained;
  const mb = (n) => (Number(n) > 0 ? Math.round(Number(n) / 1048576 * 10) / 10 : '?');
  switch (err) {
    case 'too_large':
    case 'body_too_large':
      return fill(t('admin.pluginUploadTooLarge', 'Ce fichier est trop volumineux ({mb} Mo au plus).'), { mb: mb(r.data?.limit) });
    case 'not_a_zip': return t('admin.pluginUploadNotZip', "Ce fichier n'est pas une archive .zip valide.");
    case 'bad_package':
      return fill(t('admin.pluginUploadBadPackage', 'Le paquet est refusé : {detail}'), { detail: r.data?.detail || '' });
    case 'unsupported_placement':
      return fill(t('admin.pluginUploadPlacement', "Emplacement de plugin non pris en charge : « {placement} » (outils, canaux, shaders ou studio)."), { placement: r.data?.placement || '' });
    case 'bundled_plugin': return t('admin.pluginUploadBundled', "Ce plugin est livré avec la plateforme : il ne peut pas être remplacé par un fichier.");
    case 'plugin_busy': return t('admin.pluginBusy', 'Une opération sur les plugins est déjà en cours.');
    case 'empty_body': return t('admin.pluginUploadEmpty', 'Le fichier est vide.');
    default: return `${t('admin.pluginUploadFailed', "L'envoi du plugin a échoué.")} (${err})`;
  }
}

/** The `v1.0.0 → v1.1.0` pair, or the blocked badge, for one catalog entry. */
export function updateAffordance(entry, { withButton = true } = {}) {
  if (!entry) return '';
  const from = entry.installedVersion ? `v${entry.installedVersion}` : '?';
  const to = entry.latestVersion ? `v${entry.latestVersion}` : '?';
  const versions = `<span class="adm-pupd-ver">${escHtml(from)} <i data-lucide="arrow-right"></i> <b>${escHtml(to)}</b></span>`;
  if (entry.updateBlocked) {
    return `${versions}<span class="adm-tag adm-tag-warn" title="${escHtml(entry.compatReason || '')}">${escHtml(t('admin.pluginUpdateBlocked', 'Nécessite une plateforme plus récente'))}</span>`;
  }
  if (!entry.updateAvailable) return '';
  return `${versions}${withButton
    ? `<button class="adm-btn adm-btn-accent adm-btn-sm pupd-one" data-id="${escHtml(entry.id)}"><i data-lucide="download"></i> ${escHtml(t('admin.pluginUpdateOne', 'Mettre à jour'))}</button>`
    : ''}`;
}

async function updateOne(item, password) {
  const r = await apiFetchStatus(`${API_ADMIN}?action=update_plugin`, {
    method: 'POST', body: JSON.stringify({ id: item.id, source: item.source, password }),
  });
  return { ok: !!(r.ok && r.data?.ok), error: r.data?.error || 'error', version: r.data?.version, data: r.data };
}

/**
 * Update one or several plugins. One password prompt covers the whole batch — the
 * operator authorised the act, not each individual file swap.
 * `onBusy` lets the calling tab repaint while the batch runs.
 * Resolves { done, lastError, cancelled }.
 */
export async function runPluginUpdates(ids, { onBusy } = {}) {
  if (!ids || !ids.length) return { done: 0, lastError: null, cancelled: true };
  // An item is a catalog id (the official catalog) or { id, source }.
  const items = ids.map((x) => (typeof x === 'string' ? { id: x, source: 'official' } : { id: x.id, source: x.source || 'official' }));
  return withPluginLock(() => _runUpdates(items, onBusy));
}

async function _runUpdates(items, onBusy) {
  // The password covers the official plugins (installed approved for the operator); a
  // third-party plugin comes back unapproved and is approved, with the password, afterwards.
  let pw = null;
  if (items.some((i) => i.source === 'official')) {
    pw = await askPassword(t('admin.pluginUpdateConfirm', 'Mettre à jour ce(s) plugin(s) ? Confirmez avec votre mot de passe administrateur :'));
    if (!pw) return { done: 0, lastError: null, cancelled: true };
  }

  if (onBusy) onBusy(true);
  toast(t('admin.pluginUpdating', 'Mise à jour des plugins (téléchargement + vérification)…'), 'info');

  let done = 0;
  let lastError = null;
  let lastData = null;
  try {
    for (const item of items) {
      const r = await updateOne(item, pw);
      if (r.ok) done += 1;
      else {
        lastError = r.error;
        lastData = r.data;
        if (BATCH_FATAL.has(r.error)) break;   // the rest would fail identically
      }
    }
  } finally {
    if (onBusy) onBusy(false);
  }
  if (done) toast(t('admin.pluginUpdated', '{n} plugin(s) mis à jour ✓', { n: done }).replace('{n}', done), 'success');
  if (lastError) toast(pluginUpdateErrorText(lastError, lastData), 'error');
  return { done, lastError, cancelled: false };
}
