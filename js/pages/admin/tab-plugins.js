/**
 * Admin SPA — Plugins tab
 * =======================
 * Lists every discovered plugin grouped by placement and lets the operator
 * enable/disable each. Disabling persists to api/disabled-plugins.json; the
 * server filters discovery so a disabled plugin no longer loads in the viewer.
 */

'use strict';

import { API_ADMIN, t, escHtml, apiFetch, apiFetchStatus, toast, el, refreshIcons, askPassword, throttleText } from './shared.js';
import { fetchPluginUpdates, runPluginUpdates, withPluginLock, uploadPluginFile, uploadErrorText,
         updateNotesHtml, notesHtml, fetchPluginChangelog, fill } from './plugin-update.js';

let _plugins = [];
let _state = 'loading';   // 'loading' | 'loaded' | 'error' — distinguishes a genuine
                          // empty list from a still-loading / failed fetch (was an
                          // infinite spinner on a fresh install with 0 plugins).
let _updates = {};        // '<placement>/<id>' → catalog entry; empty until the
                          // catalog answers, and stays empty if it never does.
const _notesOpen = new Set();   // plugin paths whose own CHANGELOG.md is unfolded
const _notesCache = new Map();  // plugin path → [{version, notes}] (read once per list load)

const PLACEMENTS = [
  { key: 'tools',    icon: 'wrench',  labelKey: 'admin.placementTools',    labelDef: 'Outils (barre d\'outils)' },
  { key: 'channels', icon: 'sliders-horizontal', labelKey: 'admin.placementChannels', labelDef: 'Canaux (par-canal)' },
  { key: 'shaders',  icon: 'layers',  labelKey: 'admin.placementShaders',  labelDef: 'Modes de rendu (shaders)' },
  { key: 'studio',   icon: 'app-window', labelKey: 'admin.placementStudio', labelDef: 'Studio (vues avancées)' },
];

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

/** The unfolded changelog of one installed plugin, from the cache. */
function notesBody(path) {
  const versions = _notesCache.get(path);
  if (versions === undefined) return `<span class="spinner spinner-sm"></span>`;
  if (versions === null) return `<div class="adm-muted">${escHtml(t('admin.pluginNotesError', 'Notes de version indisponibles.'))}</div>`;
  if (!versions.length) return `<div class="adm-muted">${escHtml(t('admin.pluginNotesNone', "Ce plugin ne fournit pas de notes de version."))}</div>`;
  return notesHtml(versions);
}

async function toggleNotes(path) {
  if (_notesOpen.has(path)) _notesOpen.delete(path); else _notesOpen.add(path);
  const open = _notesOpen.has(path);
  const body = document.querySelector(`[data-notes-for="${CSS.escape(path)}"]`);
  const btn = document.querySelector(`.adm-plugin-notes-btn[data-path="${CSS.escape(path)}"]`);
  if (btn) btn.setAttribute('aria-expanded', String(open));
  if (!body) return;
  body.hidden = !open;
  if (!open) return;
  if (!_notesCache.has(path)) {
    body.innerHTML = notesBody(path);
    _notesCache.set(path, await fetchPluginChangelog(path));
  }
  body.innerHTML = notesBody(path);
}

// ── Adding a custom plugin from the panel ─────────────────────────────────────
// The upload takes the place of FTP: the zip is put into js/modules and nothing else
// happens. The plugin is NOT approved and does not run until the operator approves
// its exact content below (mode choice + password), as for a plugin dropped by FTP.
function uploadCard() {
  return `<div class="adm-card adm-plugin-upload">
      <div class="adm-card-head"><i data-lucide="upload"></i><span>${escHtml(t('admin.pluginUploadTitle', 'Ajouter un plugin personnalisé'))}</span></div>
      <div class="adm-card-body">
        <p class="adm-page-sub" style="margin:0 0 10px">${escHtml(t('admin.pluginUploadHint', "Envoyez l'archive .zip d'un plugin (plugin.json à la racine). Il est ajouté sans FTP mais reste inactif tant que vous ne l'avez pas approuvé dans la liste ci-dessous."))}</p>
        <div class="adm-dropzone" id="plugin-drop" role="button" tabindex="0"
             aria-label="${escHtml(t('admin.pluginUploadChoose', 'Choisir un fichier .zip'))}">
          <i data-lucide="file-archive"></i>
          <span>${escHtml(t('admin.pluginUploadDrop', 'Déposez un .zip ici, ou cliquez pour le choisir'))}</span>
          <input type="file" id="plugin-file" accept=".zip,application/zip" hidden>
        </div>
      </div>
    </div>`;
}

function bindUpload(root) {
  const zone = root.querySelector('#plugin-drop');
  const input = root.querySelector('#plugin-file');
  if (!zone || !input) return;
  zone.addEventListener('click', () => input.click());
  zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => { const f = input.files && input.files[0]; input.value = ''; if (f) onUpload(f); });
  ['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.remove('is-over'); }));
  zone.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) onUpload(f); });
}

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
    const needsApproval = d.tier === 'untrusted';
    toast(fill(needsApproval
      ? t('admin.pluginUploaded', 'Plugin « {name} » v{version} ajouté. Approuvez-le dans la liste pour l\'activer.')
      : t('admin.pluginUploadedReady', 'Plugin « {name} » v{version} ajouté.'), { name: d.name, version: d.version }), 'success');
    _notesCache.delete(d.path);
    await load(true);
    document.querySelector(`.adm-plugin-row[data-path="${CSS.escape(d.path)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } else {
    toast(uploadErrorText(done), 'error');
  }
}

function row(p, isProtected) {
  // compat === false → the server-side gate excludes this plugin from discovery
  // (its index.js is never loaded); explain WHY inline and freeze the toggle.
  const incompatible = p.compat === false;
  const tier = p.trust && p.trust.tier;
  const untrusted = tier === 'untrusted';
  const dis = (p.enabled && !incompatible && !untrusted) ? '' : 'is-off';
  const lock = (isProtected || incompatible) ? 'disabled' : '';
  // Why the switch is frozen: a tooltip for the mouse, a description for a screen reader.
  const lockWhy = isProtected
    ? t('admin.lastShaderWarn', 'Au moins un mode de rendu doit rester actif.')
    : (incompatible ? t('admin.compatIntro', 'Un plugin incompatible n\'est pas chargé par le viewer ; il redevient actif dès qu\'une mise à jour satisfait sa contrainte de version.') : '');
  const whyId = `plugin-lock-${String(p.path || p.id || '').replace(/[^A-Za-z0-9_-]/g, '-')}`;
  const [badgeCls, badgeKey, badgeDef] = TRUST_BADGE[tier] || ['', '', ''];
  const badgeTxt = badgeKey ? t(badgeKey, badgeDef) : '';
  const meta = [p.version ? `v${escHtml(p.version)}` : '', p.creator ? escHtml(p.creator) : '', escHtml(p.path)]
    .filter(Boolean).join(' · ');
  const hashShort = p.trust && p.trust.hash ? p.trust.hash.slice(0, 12) : '';
  // Catalog verdict for this plugin, when the catalog has answered. The server
  // decides both halves (newer AND compatible); this tab only draws them.
  const upd = _updates[p.path];
  const updTag = upd && upd.updateAvailable
    ? ` <span class="adm-tag adm-tag-ok">${escHtml(t('mkt.updateBadge', 'màj disponible'))}</span>` : '';
  const updRow = upd && (upd.updateAvailable || upd.updateBlocked)
    ? `<div class="adm-plugin-update">
         <span class="adm-pupd-ver">v${escHtml(upd.installedVersion || p.version || '?')} <i data-lucide="arrow-right"></i> <b>v${escHtml(upd.latestVersion || '?')}</b></span>
         ${upd.updateAvailable
           ? `<button class="adm-btn adm-btn-accent adm-btn-sm pupd-one" data-id="${escHtml(upd.id)}"><i data-lucide="download"></i> ${escHtml(t('admin.pluginUpdateOne', 'Mettre à jour'))}</button>`
           : `<span class="adm-badge adm-badge-warn" title="${escHtml(upd.compatReason || '')}">${escHtml(t('admin.pluginUpdateBlocked', 'Nécessite une plateforme plus récente'))}</span>`}
       </div>`
    : '';
  return `
    <div class="adm-plugin-row ${dis}" data-path="${escHtml(p.path)}">
      <span class="adm-plugin-ic"><i data-lucide="${escHtml(p.icon || 'puzzle')}"></i></span>
      <div class="adm-plugin-info">
        <div class="adm-plugin-name">${escHtml(p.name || p.id)}${isProtected ? ` <span class="adm-tag">${escHtml(t('admin.protectedPlugin', 'protégé'))}</span>` : ''}${badgeTxt ? ` <span class="adm-tag ${badgeCls}" title="${escHtml((p.trust && p.trust.reason) || '')}">${escHtml(badgeTxt)}</span>` : ''}${incompatible ? ` <span class="adm-tag adm-tag-warn" title="${escHtml(p.compatReason || '')}">${escHtml(t('admin.compatIncompatible', 'incompatible'))}</span>` : ''}${updTag}</div>
        <div class="adm-plugin-meta">${meta}${hashShort ? ` · <span class="adm-compat-reason" title="${escHtml(p.trust.hash)}">#${hashShort}</span>` : ''}</div>
        ${updRow}
        ${upd && upd.updateAvailable ? updateNotesHtml(upd) : ''}
        <button class="adm-btn adm-btn-ghost adm-btn-sm adm-plugin-notes-btn" data-path="${escHtml(p.path)}" aria-expanded="${_notesOpen.has(p.path)}"><i data-lucide="file-text"></i> ${escHtml(t('admin.pluginNotes', 'Notes de version'))}</button>
        <div class="adm-plugin-notes-body" data-notes-for="${escHtml(p.path)}"${_notesOpen.has(p.path) ? '' : ' hidden'}>${_notesOpen.has(p.path) ? notesBody(p.path) : ''}</div>
        ${untrusted ? trustControls(p) : ''}
      </div>
      ${untrusted ? '' : `<label class="adm-switch" title="${escHtml(lockWhy)}">
        <input type="checkbox" class="adm-plugin-toggle" data-path="${escHtml(p.path)}" ${p.enabled && !incompatible ? 'checked' : ''} ${lock}
               aria-label="${escHtml(t('admin.enablePlugin', 'Enable {name}', { name: p.name || p.id || p.path }))}"${lockWhy ? ` aria-describedby="${whyId}"` : ''}>
        <span class="adm-switch-track"><span class="adm-switch-thumb"></span></span>
      </label>${lockWhy ? `<span class="adm-sr-only" id="${whyId}">${escHtml(lockWhy)}</span>` : ''}`}
      ${(tier === 'approved-trusted' || tier === 'sandboxed') ? trustControls(p) : ''}
    </div>`;
}

function render() {
  const root = el('plugins-root');
  if (!root) return;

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
    // the operator installs from the Catalog. Point them there instead of spinning.
    root.innerHTML = `
      <div class="adm-page-head"><div>
        <h2 class="adm-page-title">${escHtml(t('admin.pluginsTitle', 'Plugins'))}</h2>
        <p class="adm-page-sub">${escHtml(t('admin.pluginsIntro', 'Activez ou désactivez les modules. Les changements s\'appliquent au prochain chargement du viewer.'))}</p>
      </div></div>
      <div class="adm-empty" style="text-align:center;padding:48px 24px;opacity:.85">
        <i data-lucide="puzzle" style="width:40px;height:40px;opacity:.5"></i>
        <p style="margin:14px 0 4px;font-weight:600">${escHtml(t('admin.pluginsEmptyTitle', 'Aucun plugin installé'))}</p>
        <p class="adm-page-sub" style="margin:0 0 16px">${escHtml(t('admin.pluginsEmptyHint', 'Les plugins s\'installent à la demande depuis le catalogue.'))}</p>
        <button class="adm-btn adm-btn-accent adm-btn-sm" id="plugins-goto-catalog"><i data-lucide="store"></i> ${escHtml(t('admin.pluginsGotoCatalog', 'Ouvrir le catalogue'))}</button>
      </div>
      ${uploadCard()}`;
    el('plugins-goto-catalog')?.addEventListener('click', () => { location.hash = '#marketplace'; });
    bindUpload(root);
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
  const updIds = _plugins.filter((p) => _updates[p.path]?.updateAvailable).map((p) => _updates[p.path].id);
  root.innerHTML = `
    <div class="adm-page-head">
      <div>
        <h2 class="adm-page-title">${escHtml(t('admin.pluginsTitle', 'Plugins'))}</h2>
        <p class="adm-page-sub">${escHtml(t('admin.pluginsIntro', 'Activez ou désactivez les modules. Les changements s\'appliquent au prochain chargement du viewer.'))} · ${enabled}/${_plugins.length}</p>
      </div>
      ${updIds.length > 1 ? `<button class="adm-btn adm-btn-accent adm-btn-sm" id="plugins-upd-all"><i data-lucide="download-cloud"></i> ${escHtml(t('admin.pluginUpdateAll', 'Tout mettre à jour'))}</button>` : ''}
    </div>
    ${updIds.length ? `<div class="adm-update-state adm-avail" style="margin-bottom:14px"><i data-lucide="sparkles"></i> ${escHtml(t('admin.pluginUpdatesFound', '{n} plugin(s) à mettre à jour', { n: updIds.length }).replace('{n}', updIds.length))}</div>` : ''}
    ${incompatCount ? `<div class="adm-update-state adm-warn" style="margin-bottom:14px"><i data-lucide="alert-triangle"></i> ${escHtml(t('admin.compatIntro', 'Un plugin incompatible n\'est pas chargé par le viewer ; il redevient actif dès qu\'une mise à jour satisfait sa contrainte de version.'))}</div>` : ''}
    ${uploadCard()}
    ${groups}`;

  bindUpload(root);
  root.querySelectorAll('.adm-plugin-notes-btn').forEach((b) =>
    b.addEventListener('click', () => toggleNotes(b.dataset.path)));
  root.querySelectorAll('.adm-plugin-toggle').forEach((cb) =>
    cb.addEventListener('change', () => onToggle(cb)));
  root.querySelectorAll('.adm-approve').forEach((b) =>
    b.addEventListener('click', () => onApprove(b.dataset.path, b.dataset.mode)));
  root.querySelectorAll('.adm-revoke').forEach((b) =>
    b.addEventListener('click', () => onRevoke(b.dataset.path)));
  root.querySelectorAll('.pupd-one').forEach((b) =>
    b.addEventListener('click', () => onUpdate([b.getAttribute('data-id')])));
  el('plugins-upd-all')?.addEventListener('click', () => onUpdate(updIds));
  refreshIcons(root);
}

async function onUpdate(ids) {
  const r = await runPluginUpdates(ids);
  if (!r.cancelled) await load(true);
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
    ? t('admin.approveTrustedWarn', 'ATTENTION : ce plugin s\'exécutera avec les pleins privilèges de la page (comme un plugin intégré). N\'approuvez « in-page » que du code que vous avez audité.')
    : t('admin.approveSandboxedWarn', 'Ce plugin s\'exécutera isolé dans un bac à sable (sans accès au DOM ni à l\'API admin).');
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
    toast(t('admin.pluginError', 'Erreur lors de l\'approbation.'), 'error');
  }
}

async function onRevoke(path) {
  if (!confirm(t('admin.revokeConfirm', 'Révoquer l\'approbation de ce plugin ? Il ne se chargera plus.'))) return;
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
    toast(t('admin.pluginError', 'Erreur lors du changement d\'état du plugin.'), 'error');
  }
}

async function fetchList() {
  // A populated list stays on screen while it refreshes; the spinner is only for
  // a first load or a retry after an error.
  if (!_plugins.length || _state === 'error') {
    _state = 'loading';
    render();
  }
  const data = await apiFetch(`${API_ADMIN}?action=plugins`);
  if (data && Array.isArray(data.plugins)) { _plugins = data.plugins; _state = 'loaded'; _notesCache.clear(); }
  else { _state = 'error'; }
  render();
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
    // The catalog lives on GitHub, so it can take a moment and can fail outright.
    // Deliberately NOT awaited: enabling and disabling plugins is this tab's job
    // and must not wait on the network, nor break when it is unavailable — the
    // update affordances simply appear once (and if) the catalog answers.
    const force = _forceUpdates;
    _forceUpdates = false;
    loadUpdates(force);
  })();
  return _loading;
}

let _loadingUpdates = null;
function loadUpdates(force = false) {
  if (_loadingUpdates) return _loadingUpdates;
  // The catalog is a signed download from GitHub: revisits within a few minutes
  // reuse the answer; a plugin change asks for a fresh one.
  if (!force && _updatesAt && Date.now() - _updatesAt < UPDATES_FRESH_MS) return Promise.resolve();
  _loadingUpdates = (async () => {
    try {
      const r = await fetchPluginUpdates();
      _updates = r.error ? {} : r.byPath;
      _updatesAt = r.error ? 0 : Date.now();
      if (_state === 'loaded') render();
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
  activate() { load(); },
  relabel() { render(); },
};
