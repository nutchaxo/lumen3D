/**
 * Admin SPA — Plugins tab
 * =======================
 * The one place for plugins: the installed ones (click one for what it does, its
 * version, who published it and when, its pictures, its release notes), a Marketplace
 * button, and a button to send a custom plugin from a .zip. Enabling, approving and
 * revoking happen here too. Disabling persists to api/disabled-plugins.json; the
 * server filters discovery so a disabled plugin no longer loads in the viewer.
 *
 * Three views share the tab: the list, one plugin's page, the marketplace
 * (plugin-market.js).
 */

'use strict';

import { API_ADMIN, t, escHtml, apiFetch, apiFetchStatus, toast, el, refreshIcons, askPassword, throttleText } from './shared.js';
import { PLACEMENTS, placementLabel, fmtDate, fill, withPluginLock, runPluginUpdates, fetchPluginUpdates,
         uploadPluginFile, uploadErrorText, updateNotesHtml, notesHtml, fetchPluginChangelog } from './plugin-update.js';
import { openMarket, closeMarket, renderMarket } from './plugin-market.js';

let _plugins = [];
let _state = 'loading';   // 'loading' | 'loaded' | 'error' — distinguishes a genuine
                          // empty list from a still-loading / failed fetch (was an
                          // infinite spinner on a fresh install with 0 plugins).
let _updates = {};        // '<placement>/<id>' → catalog entry; empty until the
                          // catalog answers, and stays empty if it never does.
let _view = 'list';       // 'list' | 'detail' | 'market'
let _detail = null;       // path of the plugin whose page is open
const _notesCache = new Map();   // plugin path → [{version, date, notes}] | null (read once per list load)

// tier → [css class, i18n key, French default]
const TRUST_BADGE = {
  bundled: ['adm-tag-ok', 'admin.trustBundled', 'intégré'],
  dev: ['adm-tag-ok', 'admin.trustDev', 'dev'],
  'approved-trusted': ['adm-tag-ok', 'admin.trustApproved', 'approuvé'],
  sandboxed: ['adm-tag-ok', 'admin.trustSandbox', 'sandbox'],
  untrusted: ['adm-tag-danger', 'admin.trustUntrusted', 'non fiable'],
};

function trustControls(p) {
  const tier = p.trust && p.trust.tier;
  if (!tier) return '';
  if (tier === 'untrusted') {
    // Not loaded until an operator approves this exact content hash.
    return `<div class="adm-trust-actions">
        <button class="adm-btn adm-btn-ghost adm-btn-sm adm-approve" data-path="${escHtml(p.path)}" data-mode="sandboxed"><i data-lucide="box"></i> ${escHtml(t('admin.approveSandboxed', 'Approuver (bac à sable)'))}</button>
        <button class="adm-btn adm-btn-ghost adm-btn-sm adm-approve" data-path="${escHtml(p.path)}" data-mode="trusted"><i data-lucide="shield-check"></i> ${escHtml(t('admin.approveTrusted', 'Approuver (in-page)'))}</button>
      </div>`;
  }
  if (tier === 'approved-trusted' || tier === 'sandboxed') {
    return `<div class="adm-trust-actions">
        <button class="adm-btn adm-btn-ghost adm-btn-sm adm-revoke" data-path="${escHtml(p.path)}"><i data-lucide="shield-off"></i> ${escHtml(t('admin.revoke', 'Révoquer'))}</button>
      </div>`;
  }
  return '';
}

/** A plugin built for another edition (official on a fork, a fork's plugin on the
 *  official platform): the operator may run it anyway, for its present bytes. */
function editionControls(p) {
  if (p.editionForced) {
    return `<button class="adm-btn adm-btn-ghost adm-btn-sm adm-edition-force" data-path="${escHtml(p.path)}" data-force="0"><i data-lucide="x-circle"></i> ${escHtml(t('admin.pluginEditionUnforce', 'Stop forcing'))}</button>`;
  }
  // Only the edition stands in the way: a platform version the plugin refuses is not forceable.
  if (p.editionOk === false && p.versionOk !== false) {
    return `<button class="adm-btn adm-btn-ghost adm-btn-sm adm-edition-force" data-path="${escHtml(p.path)}" data-force="1"><i data-lucide="alert-triangle"></i> ${escHtml(t('admin.pluginEditionForce', 'Force on this platform (unsupported)'))}</button>`;
  }
  return '';
}

async function onForceEdition(path, force) {
  const p = _plugins.find((x) => x.path === path);
  if (!p) return;
  if (force && !confirm(t('admin.pluginEditionForceConfirm', '“{name}” was built for {edition}, not for this platform. It may not work, may break a page, and nobody supports it here. Run it anyway (until its files change)?')
    .replace('{name}', p.name || p.id).replace('{edition}', p.edition || 'official'))) return;
  const r = await apiFetchStatus(`${API_ADMIN}?action=plugin_force_edition`, {
    method: 'POST', body: JSON.stringify({ path, force }),
  });
  if (r.ok && r.data?.ok) {
    toast(force ? t('admin.pluginEditionForcedToast', 'Plugin forced: reload the viewer.') : t('admin.pluginEditionUnforcedToast', 'Plugin no longer forced.'), 'success');
    load(true);
  } else {
    toast(t('admin.pluginEditionForceFailed', 'Could not change the plugin ({code}).').replace('{code}', r.data?.error || r.status), 'error');
  }
}

/** Where a plugin came from, as a sentence. */
function sourceText(p) {
  if (p.source === 'official') return t('admin.pluginSourceOfficial', 'Marketplace officiel');
  if (p.source === 'custom') return t('admin.pluginSourceCustom', 'Plugin personnalisé (envoyé en .zip)');
  if (p.source) return fill(t('admin.pluginSourceMarket', 'Marketplace « {name} »'), { name: p.sourceName || p.source });
  return t('admin.pluginSourceManual', 'Déposé à la main sur le serveur');
}

function cover(p, big = false) {
  const src = p.images && p.images[0];
  return src
    ? `<img class="mkt-img" src="${escHtml(src)}" alt="">`
    : `<span class="${big ? 'mkt-ph mkt-ph-big' : 'adm-plugin-ic'}"><i data-lucide="${escHtml(p.icon || 'puzzle')}"></i></span>`;
}

function badges(p) {
  const tier = p.trust && p.trust.tier;
  const [badgeCls, badgeKey, badgeDef] = TRUST_BADGE[tier] || ['', '', ''];
  const badgeTxt = badgeKey ? t(badgeKey, badgeDef) : '';
  const upd = _updates[p.path];
  const forced = p.editionForced
    ? ` <span class="adm-tag adm-tag-forced" title="${escHtml(p.editionReason || '')}">${escHtml(t('admin.pluginEditionForced', 'unsupported (forced)'))}</span>` : '';
  return `${badgeTxt ? ` <span class="adm-tag ${badgeCls}" title="${escHtml((p.trust && p.trust.reason) || '')}">${escHtml(badgeTxt)}</span>` : ''}${forced}${p.compat === false ? ` <span class="adm-tag adm-tag-warn" title="${escHtml(p.compatReason || '')}">${escHtml(t('admin.compatIncompatible', 'incompatible'))}</span>` : ''}${upd && upd.updateAvailable ? ` <span class="adm-tag adm-tag-ok">${escHtml(t('mkt.updateBadge', 'màj disponible'))}</span>` : ''}`;
}

function updateRow(p) {
  const upd = _updates[p.path];
  if (!upd || !(upd.updateAvailable || upd.updateBlocked)) return '';
  return `<div class="adm-plugin-update">
       <span class="adm-pupd-ver">v${escHtml(upd.installedVersion || p.version || '?')} <i data-lucide="arrow-right"></i> <b>v${escHtml(upd.latestVersion || '?')}</b></span>
       ${upd.updateAvailable
         ? `<button class="adm-btn adm-btn-accent adm-btn-sm pupd-one" data-id="${escHtml(upd.id)}" data-source="${escHtml(upd.source || 'official')}"><i data-lucide="download"></i> ${escHtml(t('admin.pluginUpdateOne', 'Mettre à jour'))}</button>`
         : `<span class="adm-tag adm-tag-warn" title="${escHtml(upd.compatReason || '')}">${escHtml(t('admin.pluginUpdateBlocked', 'Nécessite une plateforme plus récente'))}</span>`}
     </div>
     ${upd.updateAvailable ? updateNotesHtml(upd) : ''}`;
}

function toggleSwitch(p, isProtected) {
  const incompatible = p.compat === false;
  const lock = (isProtected || incompatible) ? 'disabled' : '';
  // Why the switch is frozen: a tooltip for the mouse, a description for a screen reader.
  const lockWhy = isProtected
    ? t('admin.lastShaderWarn', 'Au moins un mode de rendu doit rester actif.')
    : (incompatible ? t('admin.compatIntro', "Un plugin incompatible n'est pas chargé par le viewer ; il redevient actif dès qu'une mise à jour satisfait sa contrainte de version.") : '');
  const whyId = `plugin-lock-${String(p.path || p.id || '').replace(/[^A-Za-z0-9_-]/g, '-')}`;
  return `<label class="adm-switch" title="${escHtml(lockWhy)}">
        <input type="checkbox" class="adm-plugin-toggle" data-path="${escHtml(p.path)}" ${p.enabled && !incompatible ? 'checked' : ''} ${lock}
               aria-label="${escHtml(t('admin.enablePlugin', 'Enable {name}', { name: p.name || p.id || p.path }))}"${lockWhy ? ` aria-describedby="${whyId}"` : ''}>
        <span class="adm-switch-track"><span class="adm-switch-thumb"></span></span>
      </label>${lockWhy ? `<span class="adm-sr-only" id="${whyId}">${escHtml(lockWhy)}</span>` : ''}`;
}

function row(p, isProtected) {
  // compat === false → the server-side gate excludes this plugin from discovery
  // (its index.js is never loaded); explain WHY inline and freeze the toggle.
  const tier = p.trust && p.trust.tier;
  const untrusted = tier === 'untrusted';
  const dis = (p.enabled && p.compat !== false && !untrusted) ? '' : 'is-off';
  const meta = [p.version ? `v${escHtml(p.version)}` : '', p.creator ? escHtml(p.creator) : '', escHtml(p.path)].filter(Boolean).join(' · ');
  const hashShort = p.trust && p.trust.hash ? p.trust.hash.slice(0, 12) : '';
  return `
    <div class="adm-plugin-row ${dis}" data-path="${escHtml(p.path)}">
      <span class="adm-plugin-thumb">${cover(p)}</span>
      <div class="adm-plugin-info">
        <div class="adm-plugin-name"><button class="adm-plugin-open" data-path="${escHtml(p.path)}" title="${escHtml(t('admin.pluginRowOpen', 'Voir les détails'))}">${escHtml(p.name || p.id)}</button>${isProtected ? ` <span class="adm-tag">${escHtml(t('admin.protectedPlugin', 'protégé'))}</span>` : ''}${badges(p)}</div>
        <div class="adm-plugin-meta">${meta}${hashShort ? ` · <span class="adm-compat-reason" title="${escHtml(p.trust.hash)}">#${hashShort}</span>` : ''}</div>
        ${p.description ? `<div class="adm-plugin-desc">${escHtml(p.description)}</div>` : ''}
        ${updateRow(p)}
        ${untrusted ? trustControls(p) : ''}
      </div>
      ${untrusted ? '' : toggleSwitch(p, isProtected)}
      ${(tier === 'approved-trusted' || tier === 'sandboxed') ? trustControls(p) : ''}
    </div>`;
}

// ── The list ──────────────────────────────────────────────────────────────────

function header(subtitle) {
  return `<div class="adm-page-head">
      <div>
        <h2 class="adm-page-title">${escHtml(t('admin.pluginsTitle', 'Plugins'))}</h2>
        <p class="adm-page-sub">${subtitle}</p>
      </div>
      <div class="adm-plugins-actions">
        <button class="adm-btn adm-btn-accent adm-btn-sm" id="plugins-market"><i data-lucide="store"></i> ${escHtml(t('admin.pluginsMarketplace', 'Marketplace'))}</button>
        <button class="adm-btn adm-btn-ghost adm-btn-sm" id="plugins-upload"><i data-lucide="upload"></i> ${escHtml(t('admin.pluginsUploadBtn', 'Télécharger un plugin custom'))}</button>
        <input type="file" id="plugin-file" accept=".zip,application/zip" hidden>
      </div>
    </div>`;
}

function bindHeader(root) {
  const input = root.querySelector('#plugin-file');
  root.querySelector('#plugins-market')?.addEventListener('click', openMarketView);
  root.querySelector('#plugins-upload')?.addEventListener('click', () => input?.click());
  input?.addEventListener('change', () => { const f = input.files && input.files[0]; input.value = ''; if (f) onUpload(f); });
}

function renderList(root) {
  if (_state === 'loading') {
    root.innerHTML = `<div class="adm-loading"><span class="spinner spinner-lg"></span></div>`;
    return;
  }
  if (_state === 'error') {
    root.innerHTML = `
      <div class="adm-page-head"><div><h2 class="adm-page-title">${escHtml(t('admin.pluginsTitle', 'Plugins'))}</h2></div></div>
      <div class="adm-update-state adm-warn" style="display:flex;align-items:center;gap:10px">
        <i data-lucide="alert-triangle"></i>
        <span>${escHtml(t('admin.pluginsLoadError', 'Impossible de charger la liste des plugins.'))}</span>
        <button class="adm-btn adm-btn-ghost adm-btn-sm" id="plugins-retry">${escHtml(t('admin.retry', 'Réessayer'))}</button>
      </div>`;
    el('plugins-retry')?.addEventListener('click', load);
    refreshIcons(root);
    return;
  }
  if (!_plugins.length) {
    // Loaded, genuinely empty — a fresh (un-bundled) install has no plugins until
    // the operator installs from the marketplace. Point them there instead of spinning.
    root.innerHTML = `${header(escHtml(t('admin.pluginsIntro', "Activez ou désactivez les modules. Les changements s'appliquent au prochain chargement du viewer.")))}
      <div class="adm-empty" style="text-align:center;padding:48px 24px;opacity:.85">
        <i data-lucide="puzzle" style="width:40px;height:40px;opacity:.5"></i>
        <p style="margin:14px 0 4px;font-weight:600">${escHtml(t('admin.pluginsEmptyTitle', 'Aucun plugin installé'))}</p>
        <p class="adm-page-sub" style="margin:0 0 16px">${escHtml(t('admin.pluginsEmptyHint', "Les plugins s'installent à la demande depuis la marketplace."))}</p>
      </div>`;
    bindHeader(root);
    refreshIcons(root);
    return;
  }

  const enabled = _plugins.filter((p) => p.enabled).length;
  // Recompute "protected" (last enabled shader) from the live in-memory state so a
  // toggle reflects immediately, without waiting for a server refetch.
  const enabledShaders = _plugins.filter((p) => p.placement === 'shaders' && p.enabled);
  const isProtected = (p) => p.placement === 'shaders' && p.enabled && enabledShaders.length <= 1;
  const groups = PLACEMENTS.map((pl) => {
    const items = _plugins.filter((p) => p.placement === pl.key);
    if (!items.length) return '';
    return `
      <div class="adm-card">
        <div class="adm-card-head"><i data-lucide="${pl.icon}"></i><span>${escHtml(t(pl.labelKey, pl.labelDef))}</span>
          <span class="adm-card-count">${items.filter((p) => p.enabled).length}/${items.length}</span></div>
        <div class="adm-card-body adm-plugin-list">${items.map((p) => row(p, isProtected(p))).join('')}</div>
      </div>`;
  }).join('');

  const incompatCount = _plugins.filter((p) => p.compat === false).length;
  const upds = _plugins.filter((p) => _updates[p.path]?.updateAvailable).map((p) => _updates[p.path]);
  const sub = `${escHtml(t('admin.pluginsIntro', "Activez ou désactivez les modules. Les changements s'appliquent au prochain chargement du viewer."))} · ${enabled}/${_plugins.length}`;
  root.innerHTML = `${header(sub)}
    ${upds.length ? `<div class="adm-update-state adm-avail" style="margin-bottom:14px;display:flex;align-items:center;gap:10px"><i data-lucide="sparkles"></i> <span style="flex:1">${escHtml(fill(t('admin.pluginUpdatesFound', '{n} plugin(s) à mettre à jour'), { n: upds.length }))}</span>${upds.length > 1 ? `<button class="adm-btn adm-btn-accent adm-btn-sm" id="plugins-upd-all"><i data-lucide="download-cloud"></i> ${escHtml(t('admin.pluginUpdateAll', 'Tout mettre à jour'))}</button>` : ''}</div>` : ''}
    ${incompatCount ? `<div class="adm-update-state adm-warn" style="margin-bottom:14px"><i data-lucide="alert-triangle"></i> ${escHtml(t('admin.compatIntro', "Un plugin incompatible n'est pas chargé par le viewer ; il redevient actif dès qu'une mise à jour satisfait sa contrainte de version."))}</div>` : ''}
    ${groups}`;

  bindHeader(root);
  bindRows(root);
  root.querySelectorAll('.adm-plugin-open').forEach((b) => b.addEventListener('click', () => openDetail(b.dataset.path)));
  root.querySelectorAll('.adm-plugin-row').forEach((r) => r.addEventListener('click', (e) => {
    if (e.target.closest('button, label, input, summary, a, details, .adm-plugin-update')) return;
    openDetail(r.dataset.path);
  }));
  el('plugins-upd-all')?.addEventListener('click', () => onUpdate(upds.map((u) => ({ id: u.id, source: u.source }))));
  refreshIcons(root);
}

/** The buttons a row and a plugin's page have in common. */
function bindRows(root) {
  root.querySelectorAll('.adm-plugin-toggle').forEach((cb) => cb.addEventListener('change', () => onToggle(cb)));
  root.querySelectorAll('.adm-approve').forEach((b) => b.addEventListener('click', () => onApprove(b.dataset.path, b.dataset.mode)));
  root.querySelectorAll('.adm-revoke').forEach((b) => b.addEventListener('click', () => onRevoke(b.dataset.path)));
  root.querySelectorAll('.pupd-one').forEach((b) => b.addEventListener('click', () => onUpdate([{ id: b.dataset.id, source: b.dataset.source }])));
  root.querySelectorAll('.adm-plugin-uninstall').forEach((b) => b.addEventListener('click', () => onUninstall(b.dataset.path)));
  root.querySelectorAll('.adm-edition-force').forEach((b) => b.addEventListener('click', () => onForceEdition(b.dataset.path, b.dataset.force === '1')));
}

// ── One plugin's page ─────────────────────────────────────────────────────────

function fact(label, value) {
  return value ? `<div><dt>${escHtml(label)}</dt><dd>${value}</dd></div>` : '';
}

function renderDetail(root) {
  const p = _plugins.find((x) => x.path === _detail);
  if (!p) { _view = 'list'; _detail = null; renderList(root); return; }
  const tier = p.trust && p.trust.tier;
  const enabledShaders = _plugins.filter((x) => x.placement === 'shaders' && x.enabled);
  const isProtected = p.placement === 'shaders' && p.enabled && enabledShaders.length <= 1;
  const mode = (p.trust && p.trust.mode) || (p.sandbox ? 'sandboxed' : null);
  const modeText = tier === 'untrusted' ? t('admin.pluginModeNone', "Pas encore approuvé : ne s'exécute pas")
    : mode === 'sandboxed' ? t('admin.pluginModeSandbox', 'Bac à sable (isolé)') : t('admin.pluginModeInPage', 'In-page (confiance totale)');
  const compat = Array.isArray(p.platformCompat) ? p.platformCompat.join(', ') : (p.platformCompat || '');
  const shots = Array.isArray(p.images) ? p.images : [];
  root.innerHTML = `
    <div class="adm-page-head">
      <div><button class="adm-btn adm-btn-ghost adm-btn-sm" id="plugin-back"><i data-lucide="arrow-left"></i> ${escHtml(t('admin.pluginsBack', 'Retour aux plugins'))}</button></div>
    </div>
    <div class="adm-card plugin-hero">
      <div class="plugin-hero-cover">${cover(p, true)}</div>
      <div class="plugin-hero-main">
        <h2 class="adm-page-title" style="margin:0">${escHtml(p.name || p.id)}</h2>
        <div class="adm-plugin-meta" style="margin:4px 0 8px">${p.version ? `v${escHtml(p.version)}` : ''}${p.creator ? ` · ${escHtml(p.creator)}` : ''} · ${escHtml(placementLabel(p.placement))}${badges(p)}</div>
        <p class="plugin-hero-desc">${escHtml(p.description || t('admin.pluginNoDescription', 'Aucune description.'))}</p>
        ${updateRow(p)}
        <div class="plugin-hero-actions">
          ${tier === 'untrusted' ? trustControls(p) : ''}
          ${tier === 'untrusted' ? '' : toggleSwitch(p, isProtected)}
          ${(tier === 'approved-trusted' || tier === 'sandboxed') ? trustControls(p) : ''}
          ${editionControls(p)}
          ${tier === 'bundled' ? '' : `<button class="adm-btn adm-btn-ghost adm-btn-sm adm-plugin-uninstall" data-path="${escHtml(p.path)}"><i data-lucide="trash-2"></i> ${escHtml(t('mkt.uninstall', 'Désinstaller'))}</button>`}
        </div>
      </div>
    </div>
    ${tier === 'untrusted' ? `<div class="adm-update-state adm-warn" style="margin:12px 0"><i data-lucide="shield-alert"></i> ${escHtml(t('admin.pluginUntrustedNote', "Ce plugin n'est pas approuvé : il ne s'exécute pas. Vérifiez son origine, puis approuvez-le ci-dessus (l'approbation est liée à son contenu exact)."))}</div>` : ''}
    <div class="adm-card" style="margin-top:14px"><div class="adm-card-body">
      <dl class="mkt-facts">
        ${fact(t('admin.pluginDetailVersion', 'Version'), p.version ? `v${escHtml(p.version)}` : '')}
        <div><dt>${escHtml(t('admin.pluginDetailPublished', 'Publiée le'))}</dt><dd id="plugin-published">…</dd></div>
        ${fact(t('admin.pluginDetailInstalled', 'Installé le'), escHtml(fmtDate(p.installedAt)))}
        ${fact(t('admin.pluginDetailCreator', 'Auteur'), escHtml(p.creator || ''))}
        ${fact(t('admin.pluginDetailPlacement', 'Emplacement'), `${escHtml(placementLabel(p.placement))}${p.subtype ? ` · ${escHtml(p.subtype)}` : ''}`)}
        ${fact(t('admin.pluginDetailSource', 'Source'), escHtml(sourceText(p)))}
        ${fact(t('admin.pluginDetailCompat', 'Compatibilité'), `${escHtml(compat || '—')} ${p.compat === false ? `<span class="adm-compat-reason">${escHtml(p.compatReason || '')}</span>` : `<span class="adm-tag adm-tag-ok">${escHtml(t('admin.mktCompatible', 'compatible'))}</span>`}`)}
        ${fact(t('admin.pluginDetailDataTypes', 'Types de données'), (p.dataTypes || []).map(escHtml).join(', '))}
        ${fact(t('admin.pluginDetailContexts', 'Contextes'), (p.contexts || []).map(escHtml).join(', '))}
        ${fact(t('admin.pluginDetailMode', 'Exécution'), escHtml(modeText))}
        ${fact(t('admin.pluginDetailCaps', 'Capacités'), ((p.trust && p.trust.declaredCaps) || []).map(escHtml).join(', '))}
        ${fact(t('admin.pluginDetailHash', 'Empreinte'), p.trust && p.trust.hash ? `<code class="adm-compat-reason" title="${escHtml(p.trust.hash)}">${escHtml(p.trust.hash.slice(0, 24))}…</code>` : '')}
      </dl>
    </div></div>
    ${shots.length ? `<div class="adm-card" style="margin-top:14px"><div class="adm-card-head"><i data-lucide="image"></i><span>${escHtml(t('admin.pluginScreens', 'Illustrations'))}</span></div>
      <div class="adm-card-body"><div class="mkt-shots">${shots.map((s) => `<a href="${escHtml(s)}" target="_blank" rel="noopener"><img src="${escHtml(s)}" alt="" loading="lazy"></a>`).join('')}</div></div></div>` : ''}
    <div class="adm-card" style="margin-top:14px"><div class="adm-card-head"><i data-lucide="file-text"></i><span>${escHtml(t('admin.pluginNotes', 'Notes de version'))}</span></div>
      <div class="adm-card-body" id="plugin-notes"><span class="spinner spinner-sm"></span></div></div>`;
  root.querySelector('#plugin-back')?.addEventListener('click', backToList);
  bindRows(root);
  refreshIcons(root);
  loadDetailNotes(p);
}

async function loadDetailNotes(p) {
  if (!_notesCache.has(p.path)) _notesCache.set(p.path, await fetchPluginChangelog(p.path));
  if (_view !== 'detail' || _detail !== p.path) return;
  const versions = _notesCache.get(p.path);
  const body = el('plugin-notes');
  if (body) {
    body.innerHTML = versions === null ? `<div class="adm-muted">${escHtml(t('admin.pluginNotesError', 'Notes de version indisponibles.'))}</div>`
      : !versions.length ? `<div class="adm-muted">${escHtml(t('admin.pluginNotesNone', 'Ce plugin ne fournit pas de notes de version.'))}</div>`
      : notesHtml(versions);
  }
  const mine = Array.isArray(versions) ? versions.find((v) => v.version === String(p.version)) : null;
  const pub = el('plugin-published');
  if (pub) pub.textContent = fmtDate(mine && mine.date) || '—';
}

function openDetail(path) {
  _view = 'detail';
  _detail = path;
  render();
  el('plugins-root')?.scrollIntoView?.({ block: 'start' });
}

function backToList() {
  _view = 'list';
  _detail = null;
  render();
}

// ── The marketplace ───────────────────────────────────────────────────────────

function openMarketView() {
  _view = 'market';
  const root = el('plugins-root');
  if (!root) return;
  openMarket(root, {
    onBack: () => { closeMarket(); _view = 'list'; load(true); },
    onChanged: () => { load(true); },
    // A third-party plugin lands unapproved: show the list, where it can be approved.
    onInstalled: async (data) => {
      closeMarket();
      _view = 'list';
      await load(true);
      document.querySelector(`.adm-plugin-row[data-path="${CSS.escape(data.path)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },
  });
}

// ── Sending a custom plugin from a .zip ───────────────────────────────────────
// The upload takes the place of FTP: the zip is put into js/modules and nothing else
// happens. The plugin is NOT approved and does not run until the operator approves
// its exact content in the list (mode choice + password), as for a plugin dropped by FTP.
async function onUpload(file) {
  if (!/\.zip$/i.test(file.name)) { toast(t('admin.pluginUploadNotZip', "Ce fichier n'est pas une archive .zip valide."), 'error'); return; }
  const done = await withPluginLock(async () => {
    toast(t('admin.pluginUploading', 'Envoi du plugin…'), 'info');
    let r = await uploadPluginFile(file);
    if (r.status === 409 && r.data?.error === 'already_installed') {
      const msg = fill(t('admin.pluginUploadReplace', '« {path} » est déjà installé (v{from}). Le remplacer par la v{to} ? Le nouveau contenu devra être approuvé de nouveau.'),
        { path: r.data.path, from: r.data.installedVersion || '?', to: r.data.version || '?' });
      if (!confirm(msg)) return { cancelled: true };
      r = await uploadPluginFile(file, { replace: true });
    }
    return r;
  });
  if (done.cancelled) return;
  if (done.ok && done.data?.ok) {
    const d = done.data;
    toast(fill(d.tier === 'untrusted'
      ? t('admin.pluginUploaded', "Plugin « {name} » v{version} ajouté. Approuvez-le dans la liste pour l'activer.")
      : t('admin.pluginUploadedReady', 'Plugin « {name} » v{version} ajouté.'), { name: d.name, version: d.version }), 'success');
    _notesCache.delete(d.path);
    _view = 'list';
    await load(true);
    document.querySelector(`.adm-plugin-row[data-path="${CSS.escape(d.path)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } else {
    toast(uploadErrorText(done), 'error');
  }
}

// ── Actions on a plugin ───────────────────────────────────────────────────────

async function onUpdate(items) {
  const r = await runPluginUpdates(items);
  if (!r.cancelled) { _notesCache.clear(); await load(true); }
}

async function onUninstall(path) {
  const p = _plugins.find((x) => x.path === path);
  if (!p || !confirm(fill(t('admin.pluginUninstallConfirm', 'Désinstaller « {name} » ? Son dossier est supprimé du serveur.'), { name: p.name || p.id }))) return;
  const done = await withPluginLock(() => apiFetchStatus(`${API_ADMIN}?action=uninstall_plugin`, { method: 'POST', body: JSON.stringify({ path }) }));
  if (done.cancelled) return;
  if (done.ok && done.data?.ok) {
    toast(t('mkt.uninstalled', 'Plugin désinstallé.'), 'success');
    _notesCache.delete(path);
    backToList();
    await load(true);
  } else if (done.data?.error === 'trust_write_failed' || done.data?.detail === 'trust_write') {
    toast(t('admin.err.trustWriteFailed', 'The plugin approval could not be saved. Check that the server can write to its data folder, then try again.'), 'error');
    await load(true);
  } else {
    toast(done.data?.error === 'last_shader' ? t('mkt.lastShader', 'Impossible : dernier mode de rendu.') : t('mkt.uninstallFailed', 'Échec de la désinstallation.'), 'error');
  }
}

// Approve an untrusted plugin, PINNED to the exact content hash the server sees.
// Re-authentication (current password) is required server-side (INV-4): approving
// is the one action that lets third-party code run, so a live admin session alone
// must not suffice (a compromised in-page script can't self-approve).
async function onApprove(path, mode) {
  const p = _plugins.find((x) => x.path === path);
  if (!p || !p.trust) return;
  const caps = (p.trust.declaredCaps || []);
  const capsNote = mode === 'sandboxed' && caps.length
    ? `\n\n${t('admin.approveCapsNote', 'Capabilities accordées')} : ${caps.join(', ')}` : '';
  const warn = mode === 'trusted'
    ? t('admin.approveTrustedWarn', "ATTENTION : ce plugin s'exécutera avec les pleins privilèges de la page (comme un plugin intégré). N'approuvez « in-page » que du code que vous avez audité.")
    : t('admin.approveSandboxedWarn', "Ce plugin s'exécutera isolé dans un bac à sable (sans accès au DOM ni à l'API admin).");
  if (!confirm(`${warn}\n\n${t('admin.approveHashNote', 'Empreinte')} : ${p.trust.hash}${capsNote}`)) return;
  const password = await askPassword(t('admin.reauthPrompt', 'Confirmez votre mot de passe administrateur pour approuver :'));
  if (!password) return;
  const r = await apiFetchStatus(`${API_ADMIN}?action=approve_plugin`, {
    method: 'POST',
    body: JSON.stringify({ path, sha256: p.trust.hash, mode, caps, password }),
  });
  if (r.ok && r.data?.ok) {
    toast(t('admin.pluginApproved', 'Plugin approuvé ✓ (rechargez le viewer)'));
    load(true);
  } else if (throttleText(r.data)) {
    toast(throttleText(r.data), 'error');
  } else if (r.data?.error === 'trust_write_failed') {
    toast(t('admin.err.trustWriteFailed', 'The plugin approval could not be saved. Check that the server can write to its data folder, then try again.'), 'error');
  } else if (r.data?.error === 'bad_password') {
    toast(t('admin.badPassword', 'Mot de passe incorrect.'), 'error');
  } else if (r.data?.error === 'hash_mismatch') {
    toast(t('admin.hashMismatch', 'Le contenu du plugin a changé — rechargez la liste et revérifiez.'), 'error');
  } else {
    toast(t('admin.pluginError', "Erreur lors de l'approbation."), 'error');
  }
}

async function onRevoke(path) {
  if (!confirm(t('admin.revokeConfirm', "Révoquer l'approbation de ce plugin ? Il ne se chargera plus."))) return;
  const r = await apiFetchStatus(`${API_ADMIN}?action=revoke_plugin`, {
    method: 'POST', body: JSON.stringify({ path }),
  });
  if (r.ok && r.data?.ok) { toast(t('admin.pluginRevoked', 'Approbation révoquée ✓')); load(true); }
  else if (r.data?.error === 'trust_write_failed') toast(t('admin.err.trustWriteFailed', 'The plugin approval could not be saved. Check that the server can write to its data folder, then try again.'), 'error');
  else toast(t('admin.pluginError', 'Erreur lors de la révocation.'), 'error');
}

async function onToggle(cb) {
  const path = cb.dataset.path;
  const enabled = cb.checked;
  cb.disabled = true;
  const r = await apiFetchStatus(`${API_ADMIN}?action=set_plugin`,
    { method: 'POST', body: JSON.stringify({ id: path, enabled }) });
  cb.disabled = false;

  if (r.ok && r.data?.ok) {
    const p = _plugins.find((x) => x.path === path);
    if (p) p.enabled = enabled;
    toast(enabled ? t('admin.pluginEnabled', 'Plugin activé ✓') : t('admin.pluginDisabled', 'Plugin désactivé ✓'));
    render();
  } else if (r.status === 409 && r.data?.error === 'last_shader') {
    cb.checked = true;   // revert
    toast(t('admin.lastShaderWarn', 'Au moins un mode de rendu doit rester actif.'), 'warning');
  } else {
    cb.checked = !enabled;  // revert
    toast(t('admin.pluginError', "Erreur lors du changement d'état du plugin."), 'error');
  }
}

// ── Loading ───────────────────────────────────────────────────────────────────

function render() {
  const root = el('plugins-root');
  if (!root) return;
  if (_view === 'market') { renderMarket(); return; }
  if (_view === 'detail') renderDetail(root); else renderList(root);
}

async function fetchList() {
  // A populated list stays on screen while it refreshes; the spinner is only for
  // a first load or a retry after an error.
  if (!_plugins.length || _state === 'error') {
    _state = 'loading';
    if (_view !== 'market') render();
  }
  const data = await apiFetch(`${API_ADMIN}?action=plugins`);
  if (data && Array.isArray(data.plugins)) { _plugins = data.plugins; _state = 'loaded'; _notesCache.clear(); }
  else { _state = 'error'; }
  if (_view !== 'market') render();
}

let _loading = null;
let _loadAgain = false;
let _forceUpdates = false;
let _updatesAt = 0;
const UPDATES_FRESH_MS = 5 * 60 * 1000;

/**
 * One listing at a time. A load asked for while one is in flight (an approval,
 * a retry) may follow a server change that the running request already missed,
 * so it is not dropped: the list is fetched once more when the running one ends.
 */
function load(forceUpdates = false) {
  if (forceUpdates) _forceUpdates = true;
  if (_loading) { _loadAgain = true; return _loading; }
  _loading = (async () => {
    try {
      do { _loadAgain = false; await fetchList(); } while (_loadAgain);
    } finally { _loading = null; }
    // The catalogs live on other hosts, so they can take a moment and can fail outright.
    // Deliberately NOT awaited: enabling and disabling plugins is this tab's job
    // and must not wait on the network, nor break when it is unavailable — the
    // update affordances simply appear once (and if) a catalog answers.
    const force = _forceUpdates;
    _forceUpdates = false;
    loadUpdates(force);
  })();
  return _loading;
}

let _loadingUpdates = null;
function loadUpdates(force = false) {
  if (_loadingUpdates) return _loadingUpdates;
  // A catalog is a download from another host: revisits within a few minutes
  // reuse the answer; a plugin change asks for a fresh one.
  if (!force && _updatesAt && Date.now() - _updatesAt < UPDATES_FRESH_MS) return Promise.resolve();
  _loadingUpdates = (async () => {
    try {
      // The official catalog, and every other marketplace an installed plugin came from:
      // a plugin is only ever updated from the source it was installed from.
      const sources = new Set(['official']);
      for (const p of _plugins) if (p.source && p.source !== 'custom') sources.add(p.source);
      const merged = {};
      let failed = false;
      for (const id of sources) {
        const r = await fetchPluginUpdates(id);
        if (r.error) { if (id === 'official') failed = true; continue; }
        for (const [path, entry] of Object.entries(r.byPath)) {
          if (entry.installed && entry.installedFrom === entry.source) merged[path] = entry;
        }
      }
      _updates = merged;
      _updatesAt = failed ? 0 : Date.now();
      if (_state === 'loaded' && _view !== 'market') render();
    } finally { _loadingUpdates = null; }
  })();
  return _loadingUpdates;
}

export const PluginsTab = {
  id: 'plugins',
  titleKey: 'admin.navPlugins',
  titleDefault: 'Plugins',
  mounted: false,
  mount() { render(); },
  activate() {
    if (_view === 'market') { renderMarket(); return; }
    load();
  },
  relabel() { render(); },
};
