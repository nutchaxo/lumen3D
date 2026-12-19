/**
 * Admin SPA — the Marketplace view of the Plugins tab
 * ====================================================
 * Every plugin of one marketplace on cards (a picture, what it is, its compatibility,
 * its state here), a detail page per plugin, and the list of marketplaces the operator
 * has added. The official catalog is signed under the platform's key and installs
 * approved for the operator; a marketplace the operator adds (a URL, saved by the
 * server) is third party: its plugins are installed UNTRUSTED and must be approved by
 * hand, in the list of installed plugins, before they run.
 *
 * Everything the catalogs say is shown through escHtml; pictures come from the
 * platform itself (action marketplace_image), never from the catalog's own address.
 */

'use strict';

import { API_ADMIN, t, escHtml, apiFetch, apiFetchStatus, toast, refreshIcons, askPassword, throttleText } from './shared.js';
import { PLACEMENTS, placementLabel, fmtDate, fill, withPluginLock, notesHtml, pluginUpdateErrorText, logoHtml, descriptionHtml } from './plugin-update.js';

let _root = null;
let _hooks = {};
let _sources = [{ id: 'official', name: 'official', url: '', official: true, signed: true }];
let _active = 'official';
const _catalogs = new Map();      // source id → the marketplace_catalog answer
let _state = 'idle';              // idle | loading | loaded | error — of the active source
let _q = '';
let _type = 'all';
let _selected = null;             // plugin id whose detail page is open
let _addOpen = false;
let _shot = 0;                    // picture shown on the detail page

const srcLabel = (s) => (s.official ? t('admin.mktOfficial', 'Officiel') : s.name);

// ── Opening and closing ───────────────────────────────────────────────────────

export function openMarket(root, hooks) {
  closeMarket();
  _root = root;
  _hooks = hooks || {};
  _selected = null;
  _addOpen = false;
  _root.addEventListener('click', onClick);
  _root.addEventListener('input', onInput);
  _root.addEventListener('submit', onSubmit);
  render();
  loadSource(_active, true);
}

export function closeMarket() {
  if (!_root) return;
  _root.removeEventListener('click', onClick);
  _root.removeEventListener('input', onInput);
  _root.removeEventListener('submit', onSubmit);
  _root = null;
}

export function renderMarket() { if (_root) render(); }

async function loadSource(id, force = false) {
  if (!force && _catalogs.has(id)) { _state = 'loaded'; render(); return; }
  _state = 'loading';
  render();
  const data = await apiFetch(`${API_ADMIN}?action=marketplace_catalog&source=${encodeURIComponent(id)}`);
  if (!_root || _active !== id) return;        // closed, or another marketplace was picked meanwhile
  if (data) {
    _catalogs.set(id, data);
    if (Array.isArray(data.sources) && data.sources.length) _sources = data.sources;
    _state = 'loaded';
  } else {
    _state = 'error';
  }
  render();
}

// ── Reading the answers ───────────────────────────────────────────────────────

const REASONS = {
  https_required: ['admin.mktErrHttps', "L'adresse doit commencer par https://."],
  private_address: ['admin.mktErrPrivate', "Cette adresse mène au réseau de ce serveur, pas à un site public : elle est refusée."],
  unresolvable: ['admin.mktErrUnresolvable', "Le nom de ce site est introuvable."],
  bad_url: ['admin.mktErrBadUrl', "Adresse invalide."],
  unreachable: ['admin.mktErrUnreachable', "Ce serveur ne répond pas."],
  http_error: ['admin.mktErrHttp', "Le serveur a répondu par une erreur ({detail}) (les redirections ne sont pas suivies)."],
  too_large: ['admin.mktErrTooLarge', 'Ce fichier est trop volumineux.'],
  bad_catalog: ['admin.mktErrBadCatalog', "Ce fichier n'est pas un catalogue de plugins."],
  signature_invalid: ['admin.mktErrSigInvalid', "La signature du catalogue ne correspond pas à la clé donnée."],
  signature_missing: ['admin.mktErrSigMissing', "Une clé est donnée mais le catalogue n'a pas de signature (<adresse>.sig)."],
  signature_unavailable: ['admin.mktErrSigUnavailable', "Ce serveur ne peut pas vérifier de signature."],
};

function reasonText(reason, detail) {
  const r = REASONS[reason];
  return r ? fill(t(r[0], r[1]), { detail: detail || '?' }) : String(reason || '');
}

function sourceErrorText(r) {
  const throttled = throttleText(r.data);
  if (throttled) return throttled;
  const d = r.data || {};
  switch (d.error) {
    case 'bad_password': return t('mkt.badPassword', 'Mot de passe incorrect.');
    case 'bad_source_url': return reasonText(d.reason, d.detail);
    case 'bad_source_key': return t('admin.mktErrBadKey', 'La clé publique doit faire 64 caractères hexadécimaux.');
    case 'source_exists': return t('admin.mktErrExists', 'Cette marketplace est déjà dans la liste.');
    case 'too_many_sources': return fill(t('admin.mktErrTooMany', 'Vingt marketplaces au plus ({limit}).'), { limit: d.limit });
    case 'source_unusable': return `${t('admin.mktErrUnusable', "Cette marketplace n'est pas utilisable :")} ${reasonText(d.reason, d.detail)}`;
    case 'official_source': return t('admin.mktErrOfficial', 'La marketplace officielle ne peut pas être retirée.');
    case 'sources_write_failed': return t('admin.mktErrWrite', "La liste n'a pas pu être enregistrée : vérifiez que le serveur peut écrire dans son dossier api/.");
    default: return `${t('admin.mktErrGeneric', "L'opération a échoué.")} (${d.error || r.status})`;
  }
}

function catalogErrorText(data) {
  if (data?.error === 'catalog_rollback') {
    const rb = data.rollback || {};
    return fill(t('mkt.rollback', "Catalogue refusé : il est plus ancien (n° {offered}) qu'un catalogue déjà accepté par ce serveur (n° {seen}).",
      { offered: rb.offered ?? '?', seen: rb.seen ?? '?' }), { offered: rb.offered ?? '?', seen: rb.seen ?? '?' });
  }
  return `${t('mkt.error', 'Catalogue indisponible')} : ${reasonText(data?.error, data?.detail)}`;
}

// ── Drawing ───────────────────────────────────────────────────────────────────

function activeSource() {
  return _sources.find((s) => s.id === _active) || { id: _active, name: _active, official: _active === 'official', signed: false, url: '' };
}

function trustBadge(p) {
  return p.placement === 'tools'
    ? `<span class="adm-tag adm-tag-ok" title="${escHtml(t('mkt.sandboxHint', 'Exécuté isolé (bac à sable)'))}">${escHtml(t('mkt.sandboxed', 'bac à sable'))}</span>`
    : `<span class="adm-tag adm-tag-warn" title="${escHtml(t('mkt.trustedHint', 'Confiance totale en page (shaders/canaux/studio)'))}">${escHtml(t('mkt.fullTrust', 'confiance totale'))}</span>`;
}

function compatBadge(p) {
  return p.compat === false
    ? `<span class="adm-tag adm-tag-danger" title="${escHtml(p.compatReason || '')}">${escHtml(t('mkt.incompatible', 'incompatible'))}</span>`
    : `<span class="adm-tag adm-tag-ok">${escHtml(t('admin.mktCompatible', 'compatible'))}</span>`;
}

// A card in the list shows the plugin's own logo, never one of its screenshots; the
// screenshots are the gallery of its page.
function cover(p, big = false) {
  const src = big && p.images && p.images[_shot];
  return src
    ? `<img class="mkt-img" src="${escHtml(src)}" alt="${escHtml((p.imageCaptions && p.imageCaptions[_shot]) || '')}" loading="lazy">`
    : `<div class="mkt-ph">${logoHtml(p, 'lg')}</div>`;
}

function stateButton(p) {
  const id = escHtml(p.id);
  if (p.installed && p.installedFrom && p.installedFrom !== p.source) {
    return `<span class="adm-tag adm-tag-warn" title="${escHtml(t('admin.pluginOtherSource', "Ce plugin a été installé depuis une autre source : désinstallez-le d'abord."))}">${escHtml(t('admin.mktInstalledElsewhere', 'installé depuis une autre source'))}</span>`;
  }
  if (p.installed && p.updateAvailable) {
    return `<button class="adm-btn adm-btn-accent adm-btn-sm" data-act="update" data-id="${id}"><i data-lucide="download"></i> ${escHtml(t('admin.pluginUpdateOne', 'Mettre à jour'))}</button>`;
  }
  if (p.installed && p.updateBlocked && p.editionMismatch) {
    return `<span class="adm-tag adm-tag-warn" title="${escHtml(p.compatReason || '')}">${escHtml(t('admin.mktOtherEdition', 'Newer version built for another edition'))}</span>`;
  }
  if (p.installed && p.updateBlocked) {
    return `<span class="adm-tag adm-tag-warn" title="${escHtml(p.compatReason || '')}">${escHtml(t('admin.pluginUpdateBlocked', 'Nécessite une plateforme plus récente'))}</span>`;
  }
  if (p.installed) return `<span class="adm-tag adm-tag-ok"><i data-lucide="check"></i> ${escHtml(t('admin.mktInstalled', 'Installé'))}</span>`;
  // Built for another edition (an official plugin on a fork, or the reverse): the only
  // obstacle the operator may lift, with a warning, for these exact bytes.
  if (p.compat === false && p.editionMismatch) {
    return `<button class="adm-btn adm-btn-ghost adm-btn-sm" data-act="install-force" data-id="${id}" title="${escHtml(p.compatReason || '')}"><i data-lucide="alert-triangle"></i> ${escHtml(t('admin.mktForceInstall', 'Force install (unsupported)'))}</button>`;
  }
  if (p.compat === false) return `<button class="adm-btn adm-btn-ghost adm-btn-sm" disabled>${escHtml(t('mkt.incompatible', 'incompatible'))}</button>`;
  return `<button class="adm-btn adm-btn-accent adm-btn-sm" data-act="install" data-id="${id}"><i data-lucide="download"></i> ${escHtml(t('mkt.install', 'Installer'))}</button>`;
}

function card(p) {
  const when = fmtDate(p.publishedAt);
  return `<article class="mkt-card" data-act="open" data-id="${escHtml(p.id)}" tabindex="0" role="button" aria-label="${escHtml(p.name || p.id)}">
      <div class="mkt-cover">${cover(p)}</div>
      <div class="mkt-card-body">
        <div class="mkt-card-title"><b>${escHtml(p.name || p.id)}</b>${p.latestVersion ? `<span class="mkt-ver">v${escHtml(p.latestVersion)}</span>` : ''}</div>
        <div class="mkt-card-meta">${escHtml(p.creator || '')}${p.creator && when ? ' · ' : ''}${escHtml(when)}</div>
        <p class="mkt-card-desc">${escHtml(p.description || '')}</p>
        <div class="mkt-card-foot">
          <span class="mkt-badges">${trustBadge(p)} ${compatBadge(p)}</span>
          <span class="mkt-card-action">${stateButton(p)}</span>
        </div>
      </div>
    </article>`;
}

function matches(p) {
  if (_type !== 'all' && p.placement !== _type) return false;
  const q = _q.trim().toLowerCase();
  return !q || `${p.name} ${p.id} ${p.description} ${p.creator}`.toLowerCase().includes(q);
}

function gridHtml() {
  const data = _catalogs.get(_active);
  const plugins = Array.isArray(data?.plugins) ? data.plugins : [];
  if (!plugins.length) return `<p class="adm-page-sub">${escHtml(t('admin.mktNoPlugins', 'Aucun plugin dans cette marketplace.'))}</p>`;
  const shown = plugins.filter(matches);
  if (!shown.length) return `<p class="adm-page-sub">${escHtml(t('admin.mktNoResults', 'Aucun plugin ne correspond à cette recherche.'))}</p>`;
  const known = new Set(PLACEMENTS.map((x) => x.key));
  const groups = PLACEMENTS.map((pl) => ({ key: pl.key, icon: pl.icon, items: shown.filter((p) => p.placement === pl.key) }));
  const other = shown.filter((p) => !known.has(p.placement));
  if (other.length) groups.push({ key: '', icon: 'puzzle', items: other });
  return groups.filter((g) => g.items.length).map((g) => `
    <h3 class="mkt-group"><i data-lucide="${g.icon}"></i> ${escHtml(g.key ? placementLabel(g.key) : t('admin.mktOtherPlacement', 'Autres'))} <span>(${g.items.length})</span></h3>
    <div class="mkt-grid">${g.items.sort((a, b) => String(a.name).localeCompare(String(b.name))).map(card).join('')}</div>`).join('');
}

function sourcesBar() {
  const chips = _sources.map((s) => `<button class="mkt-chip${s.id === _active ? ' is-on' : ''}" data-act="source" data-id="${escHtml(s.id)}"${s.id === _active ? ' aria-pressed="true"' : ' aria-pressed="false"'}>
      <i data-lucide="${s.official ? 'badge-check' : 'store'}"></i> ${escHtml(srcLabel(s))}</button>`).join('');
  return `<div class="mkt-sources">${chips}
      <button class="mkt-chip mkt-chip-add" data-act="add-toggle" aria-expanded="${_addOpen}"><i data-lucide="plus"></i> ${escHtml(t('admin.mktAddTitle', 'Ajouter une marketplace'))}</button>
    </div>`;
}

function addForm() {
  if (!_addOpen) return '';
  return `<form class="adm-card mkt-add" id="mkt-add-form" autocomplete="off">
      <div class="adm-card-body">
        <p class="adm-page-sub" style="margin:0 0 10px">${escHtml(t('admin.mktAddHint', "Collez l'adresse du catalogue d'une marketplace. Ses plugins ne sont jamais approuvés automatiquement : ils s'installent inactifs et vous les approuvez à la main, un par un."))}</p>
        <div class="mkt-add-grid">
          <label>${escHtml(t('admin.mktAddUrl', 'Adresse du catalogue (https://…)'))}
            <input class="adm-field-input" name="url" type="url" required placeholder="https://exemple.org/marketplace-catalog.json" spellcheck="false"></label>
          <label>${escHtml(t('admin.mktAddName', 'Nom (facultatif)'))}
            <input class="adm-field-input" name="name" type="text" maxlength="60"></label>
          <label>${escHtml(t('admin.mktAddKey', 'Clé publique Ed25519 (facultatif, 64 caractères hexadécimaux)'))}
            <input class="adm-field-input" name="pubkey" type="text" maxlength="64" spellcheck="false" placeholder="${escHtml(t('admin.mktAddKeyPh', 'si le catalogue est signé'))}"></label>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px">
          <button class="adm-btn adm-btn-accent adm-btn-sm" type="submit"><i data-lucide="plus"></i> ${escHtml(t('admin.mktAddBtn', 'Ajouter'))}</button>
          <button class="adm-btn adm-btn-ghost adm-btn-sm" type="button" data-act="add-toggle">${escHtml(t('admin.cancel', 'Annuler'))}</button>
        </div>
      </div>
    </form>`;
}

function sourceInfo() {
  const s = activeSource();
  const signed = s.signed
    ? `<span class="adm-tag adm-tag-ok">${escHtml(t('mkt.signedOn', 'signature vérifiée'))}</span>`
    : `<span class="adm-tag adm-tag-warn" title="${escHtml(t('admin.mktUnsignedHint', "Ce catalogue n'est pas signé : son contenu n'est pas garanti. Chaque plugin devra être approuvé à la main."))}">${escHtml(t('admin.mktUnsigned', 'non signé'))}</span>`;
  const remove = s.official ? '' : `<button class="adm-btn adm-btn-ghost adm-btn-sm" data-act="remove-source" data-id="${escHtml(s.id)}"><i data-lucide="trash-2"></i> ${escHtml(t('admin.mktRemove', 'Retirer cette marketplace'))}</button>`;
  const warn = s.official ? '' : `<div class="adm-update-state adm-warn" style="margin-top:10px"><i data-lucide="shield-alert"></i> ${escHtml(t('admin.mktThirdWarn', "Marketplace tierce : ses plugins s'installent inactifs et ne s'exécutent qu'après votre approbation, dans la liste des plugins."))}</div>`;
  return `<div class="mkt-source-info"><span class="adm-page-sub" style="margin:0">${escHtml(s.official ? t('admin.mktOfficialSub', 'Plugins du projet, signés et vérifiés.') : s.url)}</span> ${signed} ${remove}</div>${warn}`;
}

function head(title, back, backLabel) {
  return `<div class="adm-page-head">
      <div><button class="adm-btn adm-btn-ghost adm-btn-sm" data-act="${back}"><i data-lucide="arrow-left"></i> ${escHtml(backLabel)}</button>
      <h2 class="adm-page-title" style="margin-top:8px">${escHtml(title)}</h2></div>
      <button class="adm-btn adm-btn-ghost adm-btn-sm" data-act="refresh"><i data-lucide="refresh-cw"></i> ${escHtml(t('mkt.refresh', 'Actualiser'))}</button>
    </div>`;
}

function render() {
  if (!_root) return;
  if (_selected) { renderDetail(); return; }
  const data = _catalogs.get(_active);
  let body;
  if (_state === 'loading' && !data) body = `<div class="adm-loading"><span class="spinner spinner-lg"></span></div>`;
  else if (_state === 'error' && !data) body = `<div class="adm-gate-error" style="display:flex">${escHtml(t('mkt.loadFailed', 'Impossible de charger le catalogue.'))}</div>`;
  else if (data && data.configured === false) body = `<p class="adm-page-sub">${escHtml(t('mkt.notConfigured', "Aucune source de catalogue configurée (_MARKETPLACE_CATALOG_URL). Le marketplace est inactif."))}</p>`;
  else {
    const chips = [{ key: 'all', label: t('admin.mktAllTypes', 'Tous') }, ...PLACEMENTS.map((p) => ({ key: p.key, label: placementLabel(p.key) }))]
      .map((c) => `<button class="mkt-chip${_type === c.key ? ' is-on' : ''}" data-act="type" data-id="${c.key}" aria-pressed="${_type === c.key}">${escHtml(c.label)}</button>`).join('');
    body = `${data?.error ? `<div class="adm-gate-error" style="display:flex">${escHtml(catalogErrorText(data))}</div>` : ''}
      <div class="mkt-filters"><input class="adm-field-input" id="mkt-search" type="search" value="${escHtml(_q)}" placeholder="${escHtml(t('admin.mktSearch', 'Rechercher un plugin…'))}" aria-label="${escHtml(t('admin.mktSearch', 'Rechercher un plugin…'))}"><span class="mkt-types">${chips}</span></div>
      <div id="mkt-grid">${gridHtml()}</div>`;
  }
  _root.innerHTML = `${head(t('admin.mktTitle', 'Marketplace'), 'back', t('admin.pluginsBack', 'Retour aux plugins'))}
    ${sourcesBar()}${addForm()}${sourceInfo()}${body}`;
  refreshIcons(_root);
}

function renderGrid() {
  const grid = _root?.querySelector('#mkt-grid');
  if (!grid) return;
  grid.innerHTML = gridHtml();
  refreshIcons(grid);
}

function renderDetail() {
  const data = _catalogs.get(_active);
  const p = (data?.plugins || []).find((x) => x.id === _selected);
  if (!p) { _selected = null; render(); return; }
  const shots = Array.isArray(p.images) ? p.images : [];
  if (_shot >= shots.length) _shot = 0;
  const caps = Array.isArray(p.sandboxCapabilities) && p.sandboxCapabilities.length
    ? `<div><dt>${escHtml(t('mkt.caps', 'Capacités'))}</dt><dd>${p.sandboxCapabilities.map(escHtml).join(', ')}</dd></div>` : '';
  const compat = Array.isArray(p.platformCompat) ? p.platformCompat.join(', ') : (p.platformCompat || '');
  const fact = (k, v) => (v ? `<div><dt>${escHtml(k)}</dt><dd>${v}</dd></div>` : '');
  _root.innerHTML = `${head(p.name || p.id, 'back-list', t('admin.mktBack', 'Retour à la marketplace'))}
    <div class="mkt-detail">
      <div class="mkt-gallery">
        <div class="mkt-cover mkt-cover-big">${cover(p, true)}</div>
        ${shots.length > 1 ? `<div class="mkt-thumbs">${shots.map((s, i) => `<button class="mkt-thumb${i === _shot ? ' is-on' : ''}" data-act="shot" data-id="${i}" aria-label="${escHtml(t('admin.pluginScreens', 'Illustrations'))} ${i + 1}"><img src="${escHtml(s)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
      </div>
      <div class="mkt-detail-main">
        <div class="mkt-badges">${trustBadge(p)} ${compatBadge(p)}${p.installed ? ` <span class="adm-tag adm-tag-ok">${escHtml(t('admin.mktInstalled', 'Installé'))}${p.installedVersion ? ` v${escHtml(p.installedVersion)}` : ''}</span>` : ''}</div>
        <h2 class="mkt-detail-title">${logoHtml(p, 'sm')}<span>${escHtml(p.name || p.id)}</span></h2>
        <p class="mkt-detail-desc">${escHtml(p.description || t('admin.pluginNoDescription', 'Aucune description.'))}</p>
        <div class="mkt-detail-action">${stateButton(p)}</div>
        <dl class="mkt-facts">
          ${fact(t('admin.pluginDetailVersion', 'Version'), p.latestVersion ? `v${escHtml(p.latestVersion)}` : '')}
          ${fact(t('admin.pluginDetailPublished', 'Publiée le'), escHtml(fmtDate(p.publishedAt)))}
          ${fact(t('admin.pluginDetailCreator', 'Auteur'), escHtml(p.creator || ''))}
          ${fact(t('admin.pluginDetailPlacement', 'Emplacement'), escHtml(placementLabel(p.placement)))}
          ${fact(t('admin.pluginDetailCompat', 'Compatibilité'), `${escHtml(compat || '—')} ${p.compat === false ? `<span class="adm-compat-reason">${escHtml(p.compatReason || '')}</span>` : ''}`)}
          ${fact(t('admin.pluginDetailSource', 'Source'), escHtml(srcLabel(activeSource())))}
          ${caps}
        </dl>
        ${p.sections && p.sections.length ? `<a class="mkt-jump" href="#mkt-description">${escHtml(t('admin.pluginDescription', 'Description'))} ↓</a>` : ''}
        ${p.installed && p.notes && p.notes.length ? `<h3 class="mkt-sub">${escHtml(t('admin.pluginWhatsNew', 'Nouveautés'))}</h3>${notesHtml(p.notes)}` : ''}
      </div>
    </div>
    ${p.sections && p.sections.length ? `<div class="adm-card" id="mkt-description" style="margin-top:16px"><div class="adm-card-head"><i data-lucide="book-open"></i><span>${escHtml(t('admin.pluginDescription', 'Description'))}</span></div>
      <div class="adm-card-body plg-desc">${descriptionHtml(p, { intro: false })}</div></div>` : ''}
    ${p.history && p.history.length ? `<div class="adm-card" id="mkt-history" style="margin-top:16px"><div class="adm-card-head"><i data-lucide="history"></i><span>${escHtml(t('admin.pluginHistory', 'Historique des versions'))}</span></div>
      <div class="adm-card-body">${notesHtml(p.history)}</div></div>` : ''}`;
  refreshIcons(_root);
}

// ── Actions ───────────────────────────────────────────────────────────────────

function onInput(e) {
  if (e.target && e.target.id === 'mkt-search') { _q = e.target.value; renderGrid(); }
}

function onSubmit(e) {
  if (e.target && e.target.id === 'mkt-add-form') { e.preventDefault(); addSource(new FormData(e.target)); }
}

function onClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el || !_root || !_root.contains(el)) return;
  const act = el.dataset.act;
  const id = el.dataset.id;
  const plugin = () => (_catalogs.get(_active)?.plugins || []).find((x) => x.id === id);
  // A button inside a card is its own action, not "open the card".
  if (act === 'open' && e.target.closest('button, a, summary')) return;
  switch (act) {
    case 'back': _hooks.onBack?.(); break;
    case 'back-list': _selected = null; render(); break;
    case 'refresh': _catalogs.delete(_active); loadSource(_active, true); break;
    case 'source': _active = id; _selected = null; _q = ''; _type = 'all'; loadSource(id); break;
    case 'type': _type = id; render(); break;
    case 'open': _selected = id; _shot = 0; render(); break;
    case 'shot': _shot = Number(id) || 0; render(); break;
    case 'add-toggle': _addOpen = !_addOpen; render(); _root?.querySelector('#mkt-add-form input')?.focus(); break;
    case 'remove-source': removeSource(id); break;
    case 'install': { const p = plugin(); if (p) installPlugin(p, false); break; }
    case 'install-force': { const p = plugin(); if (p) installPlugin(p, false, true); break; }
    case 'update': { const p = plugin(); if (p) installPlugin(p, true); break; }
    default: break;
  }
}

// Enter / Space on a focused card opens it.
if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => {
  if (!_root || (e.key !== 'Enter' && e.key !== ' ')) return;
  const el = e.target.closest?.('.mkt-card[data-act="open"]');
  if (el && el === e.target && _root.contains(el)) { e.preventDefault(); _selected = el.dataset.id; _shot = 0; render(); }
});

async function addSource(form) {
  const url = String(form.get('url') || '').trim();
  if (!url) return;
  const password = await askPassword(t('admin.mktAddConfirm', 'Ajouter cette marketplace ? Confirmez avec votre mot de passe administrateur :'));
  if (!password) return;
  toast(t('admin.mktAdding', 'Vérification du catalogue…'), 'info');
  const r = await apiFetchStatus(`${API_ADMIN}?action=marketplace_source_add`, {
    method: 'POST', body: JSON.stringify({ url, name: String(form.get('name') || ''), pubkey: String(form.get('pubkey') || ''), password }),
  });
  if (r.ok && r.data?.ok) {
    toast(fill(t('admin.mktAdded', 'Marketplace « {name} » ajoutée ({n} plugin(s)).'), { name: r.data.source.name, n: r.data.plugins }), 'success');
    _addOpen = false;
    _active = r.data.source.id;
    _sources = [..._sources.filter((s) => s.id !== _active), r.data.source];
    _catalogs.delete(_active);
    await loadSource(_active, true);
  } else {
    toast(sourceErrorText(r), 'error');
  }
}

async function removeSource(id) {
  const s = _sources.find((x) => x.id === id);
  if (!s || s.official) return;
  if (!confirm(fill(t('admin.mktRemoveConfirm', "Retirer la marketplace « {name} » ? Les plugins déjà installés restent en place."), { name: s.name }))) return;
  const r = await apiFetchStatus(`${API_ADMIN}?action=marketplace_source_remove`, { method: 'POST', body: JSON.stringify({ id }) });
  if (r.ok && r.data?.ok) {
    toast(t('admin.mktRemoved', 'Marketplace retirée.'), 'success');
    _catalogs.delete(id);
    _sources = _sources.filter((x) => x.id !== id);
    _active = 'official';
    await loadSource('official');
  } else {
    toast(sourceErrorText(r), 'error');
  }
}

function _platformEdition() {
  const official = (_sources || []).find((s) => s && s.official);
  return (official && official.edition) || 'official';
}

async function installPlugin(p, update, forceEdition = false) {
  const official = p.source === 'official';
  let password = null;
  if (forceEdition && !confirm(fill(t('admin.mktForceConfirm', "“{name}” was built for {edition}, not for this platform ({platform}). It may not work, may break a page, and nobody supports it here. Install it anyway?"),
    { name: p.name || p.id, edition: p.edition || 'official', platform: _platformEdition() }))) {
    return;
  }
  if (official) {
    password = await askPassword(update
      ? t('admin.pluginUpdateConfirm', 'Mettre à jour ce(s) plugin(s) ? Confirmez avec votre mot de passe administrateur :')
      : t('mkt.installConfirm', 'Installer ce plugin ? Confirmez avec votre mot de passe administrateur :'));
    if (!password) return;
  } else if (!confirm(fill(t('admin.mktThirdConfirm', "Installer « {name} » depuis la marketplace « {source} » ? Le plugin sera ajouté inactif : vous devrez l'approuver à la main avant qu'il s'exécute."),
    { name: p.name || p.id, source: srcLabel(activeSource()) }))) {
    return;
  }
  const done = await withPluginLock(async () => {
    toast(t('mkt.installing', 'Installation en cours (téléchargement + vérification)…'), 'info');
    return apiFetchStatus(`${API_ADMIN}?action=${update ? 'update_plugin' : 'install_plugin'}`, {
      method: 'POST', body: JSON.stringify({ id: p.id, source: p.source, password, ...(forceEdition ? { forceEdition: true } : {}) }),
    });
  });
  if (done.cancelled) return;
  if (done.ok && done.data?.ok) {
    if (!official) {
      _catalogs.delete(_active);
      toast(t('admin.mktInstalledUntrusted', "Plugin installé, inactif : approuvez-le dans la liste pour l'activer."), 'success');
      _hooks.onInstalled?.(done.data);
      return;
    }
    toast(t('mkt.installed2', 'Plugin installé et approuvé ✓'), 'success');
    _hooks.onChanged?.();
    if (_root) await loadSource(_active, true);
  } else {
    toast(throttleText(done.data) || pluginUpdateErrorText(done.data?.error || 'error', done.data), 'error');
  }
}
