/**
 * Admin SPA — Plugin marketplace (white-label)
 * ============================================
 * Browse the CURATED, first-party plugin catalog and install in one click.
 * Installs are ALWAYS operator-initiated (this tab), re-auth'd with the admin
 * password, verified fail-closed server-side (Ed25519 catalog + release
 * signature), and land in the SAME trust gate + sandbox as any plugin — no new
 * arbitrary-code-execution surface. Reuses /api/admin.php actions:
 * marketplace_catalog / install_plugin / uninstall_plugin (Python + PHP twins).
 */

'use strict';

import { API_ADMIN, t, escHtml, apiFetch, apiFetchStatus, toast, el, refreshIcons, askPassword, throttleText } from './shared.js';
import { runPluginUpdates, installErrorText, isBusy, updateNotesHtml } from './plugin-update.js';
import { INSTALL_ERROR_KEYS } from './stale-code.js';

let _data = { configured: false, signed: false, plugins: [] };
let _busy = false;
let _state = 'idle';   // idle | loading | loaded | error

function pluginOpBusy() {
  if (!_busy && !isBusy()) return false;
  toast(t('admin.pluginBusy', 'Une opération sur les plugins est déjà en cours.'), 'warning');
  return true;
}

// A plugin's on-install trust posture: only toolbar action/toggle plugins are
// sandboxable; shaders/channels/studio run with full in-page trust (higher bar).

/** The catalog error as the operator should read it. A rollback is not an outage:
 *  the server refused a catalog older than one it already accepted (signed
 *  `serial`), which could reinstate plugin versions with known flaws. */
function catalogError(data) {
  if (data?.error === 'catalog_rollback') {
    const rb = data.rollback || {};
    return t('mkt.rollback',
      `Catalogue refusé : il est plus ancien (n° ${rb.offered ?? '?'}) qu'un catalogue déjà accepté par ce serveur (n° ${rb.seen ?? '?'}). Il pourrait réinstaller des versions de plugins corrigées depuis.`,
      { offered: rb.offered ?? '?', seen: rb.seen ?? '?' });
  }
  return `${t('mkt.error', 'Catalogue indisponible')}: ${data?.error || ''}`;
}

function _trustBadge(p) {
  const sandboxable = p.placement === 'tools';
  return sandboxable
    ? `<span class="adm-badge adm-badge-ok" title="${escHtml(t('mkt.sandboxHint', 'Exécuté isolé (bac à sable)'))}">${escHtml(t('mkt.sandboxed', 'bac à sable'))}</span>`
    : `<span class="adm-badge adm-badge-warn" title="${escHtml(t('mkt.trustedHint', 'Confiance totale en page (shaders/canaux/studio)'))}">${escHtml(t('mkt.fullTrust', 'confiance totale'))}</span>`;
}

function _card(p) {
  const caps = Array.isArray(p.sandboxCapabilities) ? p.sandboxCapabilities : [];
  const capHtml = caps.length
    ? `<div class="mkt-caps" style="margin-top:6px;font-size:11px;opacity:.7">${escHtml(t('mkt.caps', 'Capacités'))}: ${caps.map(escHtml).join(', ')}</div>`
    : '';
  // `compat` describes the catalog's LATEST build, not what is on disk. On an
  // installed plugin that is running perfectly well, an "incompatible" badge would
  // be a lie — there the blocked-update note below says the true thing instead.
  const compatBad = (!p.installed && p.compat === false)
    ? `<span class="adm-badge adm-badge-err" title="${escHtml(p.compatReason || '')}">${escHtml(t('mkt.incompatible', 'incompatible'))}</span>` : '';
  // An installed plugin the catalog has moved past leads with the update: that is
  // the action the operator came for, and uninstall stays available beside it.
  const updBadge = p.updateAvailable
    ? `<span class="adm-badge adm-badge-ok">${escHtml(t('mkt.updateBadge', 'màj disponible'))}</span>` : '';
  let action;
  if (p.installed) {
    const upd = p.updateAvailable
      ? `<button class="adm-btn adm-btn-accent adm-btn-sm pupd-one" data-id="${escHtml(p.id)}"><i data-lucide="download"></i> ${escHtml(t('admin.pluginUpdateOne', 'Mettre à jour'))}</button>` : '';
    action = `${upd}<button class="adm-btn adm-btn-ghost adm-btn-sm mkt-uninstall" data-path="${escHtml(p.placement + '/' + p.id)}"><i data-lucide="trash-2"></i> ${escHtml(t('mkt.uninstall', 'Désinstaller'))}</button>`;
  } else if (p.compat === false) action = `<button class="adm-btn adm-btn-ghost adm-btn-sm" disabled>${escHtml(t('mkt.incompatible', 'incompatible'))}</button>`;
  else action = `<button class="adm-btn adm-btn-accent adm-btn-sm mkt-install" data-id="${escHtml(p.id)}"><i data-lucide="download"></i> ${escHtml(t('mkt.install', 'Installer'))}</button>`;

  // Installed: show what is on disk, and where an update would take it.
  let versionText = p.latestVersion ? ` · v${escHtml(p.latestVersion)}` : '';
  if (p.installed && p.installedVersion) {
    versionText = (p.updateAvailable || p.updateBlocked)
      ? ` · v${escHtml(p.installedVersion)} → v${escHtml(p.latestVersion)}`
      : ` · v${escHtml(p.installedVersion)}`;
  }
  const blockedNote = p.updateBlocked
    ? `<div style="font-size:11.5px;margin-top:4px" class="adm-compat-reason" title="${escHtml(p.compatReason || '')}">${escHtml(t('admin.pluginUpdateBlocked', 'Nécessite une plateforme plus récente'))}</div>` : '';

  return `<div class="adm-card" style="padding:16px;display:flex;flex-direction:column;gap:6px">
      <div style="display:flex;align-items:center;gap:8px">
        <i data-lucide="${escHtml(p.icon || 'puzzle')}"></i>
        <b style="flex:1">${escHtml(p.name || p.id)}</b>
        ${_trustBadge(p)} ${compatBad} ${updBadge}
      </div>
      <div style="opacity:.65;font-size:12px">${escHtml(p.creator || '')} · ${escHtml(p.placement || '')}${versionText}</div>
      <div style="font-size:13px;opacity:.85">${escHtml(p.description || '')}</div>
      ${capHtml}${blockedNote}${updateNotesHtml(p)}
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">${action}</div>
    </div>`;
}

function render() {
  const root = el('marketplace-root');
  if (!root) return;

  if (_state !== 'loaded' && !_loadedAt) {
    const failed = _state === 'error';
    root.innerHTML = `<div class="adm-page-head"><div><h2 class="adm-page-title">${escHtml(t('mkt.title', 'Catalogue de plugins'))}</h2>
      ${failed ? '' : `<p class="adm-page-sub">${escHtml(t('mkt.loading', 'Chargement du catalogue…'))}</p>`}</div>
      ${failed ? `<button class="adm-btn adm-btn-ghost adm-btn-sm" id="mkt-refresh"><i data-lucide="refresh-cw"></i> ${escHtml(t('mkt.refresh', 'Actualiser'))}</button>` : ''}</div>
      ${failed ? `<div class="adm-gate-error" style="display:flex">${escHtml(t('mkt.loadFailed', 'Impossible de charger le catalogue.'))}</div>` : `<div class="adm-loading"><span class="spinner spinner-lg"></span></div>`}`;
    el('mkt-refresh')?.addEventListener('click', load);
    refreshIcons(root);
    return;
  }

  if (!_data.configured) {
    root.innerHTML = `<div class="adm-page-head"><div><h2 class="adm-page-title">${escHtml(t('mkt.title', 'Catalogue de plugins'))}</h2>
      <p class="adm-page-sub">${escHtml(t('mkt.notConfigured', "Aucune source de catalogue configurée (_MARKETPLACE_CATALOG_URL). Le marketplace est inactif."))}</p></div></div>`;
    return;
  }

  const plugins = Array.isArray(_data.plugins) ? _data.plugins : [];
  // Updatable ones lift out of "Installés" into their own section: an update is
  // time-sensitive in a way that an already-installed plugin is not.
  const updatable = plugins.filter((p) => p.installed && p.updateAvailable);
  const installed = plugins.filter((p) => p.installed && !p.updateAvailable);
  const available = plugins.filter((p) => !p.installed && p.compat !== false);
  const incompatible = plugins.filter((p) => !p.installed && p.compat === false);
  const grid = (arr) => `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px">${arr.map(_card).join('')}</div>`;
  const section = (titleKey, def, arr) => arr.length ? `<h3 style="margin:18px 0 10px">${escHtml(t(titleKey, def))} <span style="opacity:.5">(${arr.length})</span></h3>${grid(arr)}` : '';

  root.innerHTML = `
    <div class="adm-page-head">
      <div>
        <h2 class="adm-page-title">${escHtml(t('mkt.title', 'Catalogue de plugins'))}</h2>
        <p class="adm-page-sub">${escHtml(t('mkt.sub', 'Plugins first-party curés et signés. Installation en un clic, vérifiée.'))}
          ${_data.signed ? `<span class="adm-badge adm-badge-ok">${escHtml(t('mkt.signedOn', 'signature vérifiée'))}</span>` : `<span class="adm-badge adm-badge-warn" title="${escHtml(t('mkt.signedOffHint', 'Clé de signature non configurée — intégrité sha256 seule.'))}">${escHtml(t('mkt.signedOff', 'non signé'))}</span>`}</p>
      </div>
      <button class="adm-btn adm-btn-ghost adm-btn-sm" id="mkt-refresh"><i data-lucide="refresh-cw"></i> ${escHtml(t('mkt.refresh', 'Actualiser'))}</button>
    </div>
    ${_data.error ? `<div class="adm-gate-error" style="display:flex">${escHtml(catalogError(_data))}</div>` : ''}
    ${updatable.length ? `<div class="adm-update-actions" style="margin-top:14px">
        <button class="adm-btn adm-btn-accent" id="mkt-update-all"><i data-lucide="download-cloud"></i> ${escHtml(t('admin.pluginUpdateAll', 'Tout mettre à jour'))}</button>
      </div>` : ''}
    ${section('mkt.updatable', 'À mettre à jour', updatable)}
    ${section('mkt.installed', 'Installés', installed)}
    ${section('mkt.available', 'Disponibles', available)}
    ${section('mkt.incompatible2', 'Incompatibles', incompatible)}
    ${(!updatable.length && !installed.length && !available.length && !incompatible.length && !_data.error) ? `<p class="adm-page-sub">${escHtml(t('mkt.empty', 'Aucun plugin dans le catalogue.'))}</p>` : ''}`;

  el('mkt-refresh')?.addEventListener('click', load);
  root.querySelectorAll('.mkt-install').forEach((b) => b.addEventListener('click', () => install(b.getAttribute('data-id'))));
  root.querySelectorAll('.mkt-uninstall').forEach((b) => b.addEventListener('click', () => uninstall(b.getAttribute('data-path'))));
  root.querySelectorAll('.pupd-one').forEach((b) => b.addEventListener('click', () => update([b.getAttribute('data-id')])));
  el('mkt-update-all')?.addEventListener('click', () => update(updatable.map((p) => p.id)));
  refreshIcons(root);
}

let _loadedAt = 0;
let _loading = null;
function load() {
  if (_loading) return _loading;
  _loading = (async () => {
    try {
      _state = 'loading';
      if (!_loadedAt) render();
      const data = await apiFetch(`${API_ADMIN}?action=marketplace_catalog`);
      if (data) { _data = data; _loadedAt = Date.now(); _state = 'loaded'; }
      else _state = _loadedAt ? 'loaded' : 'error';
      render();
    } finally { _loading = null; }
  })();
  return _loading;
}

async function install(id) {
  if (pluginOpBusy()) return;
  const pw = await askPassword(t('mkt.installConfirm', "Installer ce plugin ? Confirmez avec votre mot de passe administrateur :"));
  if (!pw) return;
  _busy = true;
  toast(t('mkt.installing', 'Installation en cours (téléchargement + vérification)…'), 'info');
  const r = await apiFetchStatus(`${API_ADMIN}?action=install_plugin`, { method: 'POST', body: JSON.stringify({ id, password: pw }) });
  _busy = false;
  if (r.ok && r.data?.ok) { toast(t('mkt.installed2', 'Plugin installé et approuvé ✓'), 'success'); await load(); }
  else {
    const err = (r.data?.detail === 'trust_write' && 'trust_write_failed') || r.data?.error || 'error';
    if (err === 'catalog_rollback') { toast(catalogError(r.data), 'error'); return; }
    if (throttleText(r.data)) { toast(throttleText(r.data), 'error'); return; }
    if (err === 'trust_write_failed') { toast(t('admin.err.trustWriteFailed', 'The plugin approval could not be saved. Check that the server can write to its data folder, then try again.'), 'error'); return; }
    const map = { bad_password: t('mkt.badPassword', 'Mot de passe incorrect.'), already_installed: t('mkt.alreadyInstalled', 'Déjà installé.'), incompatible: t('mkt.incompatible', 'incompatible'), install_failed: t('mkt.installFailed', "Échec de l'installation (vérification échouée)."), catalog_fetch_failed: t('mkt.catalogFail', 'Catalogue inaccessible.') };
    const known = INSTALL_ERROR_KEYS[err];
    if (known) { toast(installErrorText(err, r.data), 'error'); return; }
    toast(map[err] || (t('mkt.installFailed', "Échec de l'installation.") + ' (' + err + ')'), 'error');
  }
}

async function update(ids) {
  if (pluginOpBusy()) return;
  _busy = true;
  const r = await runPluginUpdates(ids);
  _busy = false;
  if (!r.cancelled) await load();
}

async function uninstall(path) {
  if (pluginOpBusy()) return;
  if (!confirm(t('mkt.uninstallConfirm', 'Désinstaller ce plugin ?'))) return;
  _busy = true;
  const r = await apiFetchStatus(`${API_ADMIN}?action=uninstall_plugin`, { method: 'POST', body: JSON.stringify({ path }) });
  _busy = false;
  if (r.ok && r.data?.ok) { toast(t('mkt.uninstalled', 'Plugin désinstallé.'), 'success'); await load(); }
  else if (r.data?.error === 'trust_write_failed' || r.data?.detail === 'trust_write') {
    toast(t('admin.err.trustWriteFailed', 'The plugin approval could not be saved. Check that the server can write to its data folder, then try again.'), 'error');
    await load();
  }
  else toast(r.data?.error === 'last_shader' ? t('mkt.lastShader', 'Impossible : dernier mode de rendu.') : t('mkt.uninstallFailed', 'Échec de la désinstallation.'), 'error');
}

export const MarketplaceTab = {
  id: 'marketplace',
  titleKey: 'admin.navMarketplace',
  titleDefault: 'Catalogue',
  mounted: false,
  mount() { render(); },
  // The catalog is fetched from the publisher: do not repeat it on every visit.
  activate() { if (!_loadedAt || Date.now() - _loadedAt > 5 * 60 * 1000) load(); },
  relabel() { render(); },
};
