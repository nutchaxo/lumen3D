/**
 * Admin SPA — shell
 * =================
 * Auth/setup/login gating, the collapsible sidebar + hash routing, the topbar
 * (theme, language, logout) and the tab registry. Tab modules register themselves
 * and provide mount()/activate()/relabel(); the shell decides what is visible.
 */

'use strict';

import {
  I18n, Utils, API_AUTH, API_SITE, API_ADMIN, t, escHtml, apiFetch, apiFetchStatus, setCsrf,
  setUnauthorizedHandler, toast, refreshIcons, el, storageGet, storageSet, MIN_PASSWORD,
  throttleText, modalize,
} from './shared.js';
import { isDirty, discardDirty, setNavigator } from './bus.js';
import { installErrorText } from './plugin-update.js';
import * as UploadDock from './upload-dock.js';
import * as Upload from './upload-manager.js';

// id -> { id, mount, activate, relabel?, titleKey, titleDefault }. A tab may be
// registered as { id, titleKey, titleDefault, load: () => Promise<tab> }: its module
// is then imported the first time the operator opens it, so the login screen and
// the tab the operator actually uses do not parse the other fourteen.
const _tabs = new Map();
let _activeTab = null;
let _appReady = false;
// Dedicated page-editor tab (admpan.html?editor=<slug>): the shell hides its own
// chrome (sidebar/topbar) and boots straight into the Pages tab, whose editor
// then owns the whole window — the Elementor model (edit in its own tab).
const _editorOnly = /^[a-z0-9][a-z0-9_-]{0,63}$/.test(new URLSearchParams(location.search).get('editor') || '');
// Dedicated release-notes page (admpan.html?changelog=1): the same chrome-less
// shell, booting into the changelog tab — which has no sidebar entry of its own.
const _changelogOnly = new URLSearchParams(location.search).get('changelog') === '1';

export function registerTab(tab) { _tabs.set(tab.id, tab); }

// ── Gates: setup / login / app ─────────────────────────────────

function showGate(which) {
  el('setup-screen').style.display = which === 'setup' ? 'flex' : 'none';
  el('login-screen').style.display = which === 'login' ? 'flex' : 'none';
  el('admin-app').style.display    = which === 'app'   ? 'flex' : 'none';
  // The import dock is a fixed overlay: without this it would float over the
  // login card when a session expires mid-transfer.
  try { UploadDock.setGateActive(which !== 'app'); } catch (_) { /* pre-mount */ }
  if (which === 'login') setTimeout(() => el('login-username')?.focus(), 50);
  if (which === 'setup') { initWizard(); setTimeout(() => el('setup-password')?.focus(), 50); }
}

async function checkAuth(probe) {
  const data = probe !== undefined ? probe : await apiFetch(`${API_AUTH}?action=status`);
  if (data?.needsSetup) { showGate('setup'); return; }
  if (data?.authenticated) { setCsrf(data.csrf); enterApp(data.username); }
  else { showGate('login'); }
}

function enterApp(username) {
  el('header-username').textContent = username || 'admin';
  // A re-login after a session expiry must find the working tab exactly as it was
  // left: the gate only hides the panel, it does not unload it.
  const resuming = _activeTab !== null;
  showGate('app');
  _appReady = true;
  if (Utils) Utils.populateLanguageMenu?.(switchLanguage);
  refreshIcons();
  // The import dock is shell-level, not tab-level: a transfer must stay visible
  // and running while the operator works in any other tab.
  try { UploadDock.mount(); } catch (e) { console.error(e); }
  bindUploadGuard();
  if (resuming) { checkUpdateDot(); return; }
  checkUpdateDot();
  if (_changelogOnly) {
    document.body.classList.add('adm-editor-only', 'adm-changelog-only');
    switchTab('changelog', true);
    return;
  }
  if (_editorOnly) {
    document.body.classList.add('adm-editor-only');
    switchTab('pages', true);
    return;
  }
  const initial = (location.hash || '#datasets').replace('#', '');
  switchTab(_tabs.has(initial) ? initial : 'datasets', true);
}

// The "update available" dot lives in the sidebar, but it used to be set only by
// the Updates tab on its first mount: a fresh load never showed it. One cached
// check at boot, off the critical path.
function checkUpdateDot() {
  if (_changelogOnly || _editorOnly) return;
  const run = async () => {
    const d = await apiFetch(`${API_ADMIN}?action=update_check`);
    const dot = el('nav-update-dot');
    if (dot && d && d.ok !== false && d.available) dot.style.display = 'inline-block';
  };
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
  idle(() => { run().catch(() => {}); });
}

// ── Guided setup wizard (first run) ────────────────────────────
// Step 1 (account) is the ONLY mandatory step — it creates the credential + an
// authenticated session. Steps 2–4 (identity / theme / texts) then seed
// config/instance.json + config/theme.json via the authenticated site endpoint.
// The operator can Skip after step 1 (account made, defaults kept).
// The wizard is also what an operator who forgot the password lands on (the
// credential file renamed away): it must leave an existing site as it was, so the
// theme is written only when a colour is actually clicked, and then merged into the
// stored theme instead of replacing it.

const WIZ_PRESETS = [
  { id: 'green',   tokens: { '--color-primary': '#00A654', '--color-primary-hover': '#1FBB6C', '--color-primary-dark': '#008A45', '--color-primary-subtle': 'rgba(0,166,84,0.15)', '--color-accent': '#00D2FF' } },
  { id: 'blue',    tokens: { '--color-primary': '#2F6BFF', '--color-primary-hover': '#5484FF', '--color-primary-dark': '#2050D0', '--color-primary-subtle': 'rgba(47,107,255,0.15)', '--color-accent': '#00D2FF' } },
  { id: 'purple',  tokens: { '--color-primary': '#7C5CFF', '--color-primary-hover': '#9B80FF', '--color-primary-dark': '#5F3FE0', '--color-primary-subtle': 'rgba(124,92,255,0.15)', '--color-accent': '#FF5CE1' } },
  { id: 'teal',    tokens: { '--color-primary': '#0FC5A8', '--color-primary-hover': '#2DD8BD', '--color-primary-dark': '#0A9E86', '--color-primary-subtle': 'rgba(15,197,168,0.15)', '--color-accent': '#2FE0FF' } },
  { id: 'orange',  tokens: { '--color-primary': '#FF7A2F', '--color-primary-hover': '#FF965A', '--color-primary-dark': '#E05F16', '--color-primary-subtle': 'rgba(255,122,47,0.15)', '--color-accent': '#FFC857' } },
  { id: 'crimson', tokens: { '--color-primary': '#E5484D', '--color-primary-hover': '#F06B6F', '--color-primary-dark': '#C0353A', '--color-primary-subtle': 'rgba(229,72,77,0.15)', '--color-accent': '#FF9CA0' } },
];

let _wizStep = 1;
let _wizBusy = false;
let _wizUsername = 'admin';
let _wizPassword = '';
let _wizPreset = null;
// Bumped by every initWizard(): a theme probe answering for an earlier run of the
// wizard must not mark a swatch in this one.
let _wizRun = 0;

function setupError(msg) {
  const box = el('setup-error');
  if (!box) return;
  el('setup-error-msg').textContent = msg;
  box.style.display = msg ? 'flex' : 'none';
}

function _markWizSwatch(id) {
  const host = el('setup-swatches');
  if (!host) return;
  host.querySelectorAll('.setup-swatch').forEach((s) => {
    const on = !!id && s.dataset.preset === id;
    s.style.borderColor = on ? 'var(--text-primary,#fff)' : 'transparent';
    s.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function _isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

async function _fetchWizTheme() {
  const doc = await apiFetch(`${API_SITE}?action=get&doc=theme`);
  return _isPlainObject(doc) ? doc : null;
}

// The swatch that stands for the colour the site has now: green when the stored
// theme sets no primary colour (it is the shipped default), the preset whose
// primary matches, none for a colour of the operator's own.
function _wizPresetOfTheme(doc) {
  const primary = _isPlainObject(doc?.tokens) ? doc.tokens['--color-primary'] : undefined;
  if (primary === undefined || primary === null || primary === '') return WIZ_PRESETS[0].id;
  const want = String(primary).trim().toLowerCase();
  const hit = WIZ_PRESETS.find((p) => p.tokens['--color-primary'].toLowerCase() === want);
  return hit ? hit.id : null;
}

async function _showWizThemeStep() {
  if (_wizPreset) return;
  const run = _wizRun;
  const doc = await _fetchWizTheme();
  if (run !== _wizRun || _wizPreset) return;
  _markWizSwatch(doc ? _wizPresetOfTheme(doc) : null);
}

// The chosen preset over the stored theme: its tokens replace the same tokens, and
// the per-mode overrides of those tokens are dropped so the colour shows in both
// modes; every other setting (font, radius, other colours, other overrides) stays.
function _wizThemeBody(doc, preset) {
  const base = _isPlainObject(doc) ? doc : {};
  const strip = (mode) => {
    const out = Object.assign({}, _isPlainObject(base[mode]) ? base[mode] : {});
    Object.keys(preset.tokens).forEach((k) => { delete out[k]; });
    return out;
  };
  return Object.assign({}, base, {
    tokens: Object.assign({}, _isPlainObject(base.tokens) ? base.tokens : {}, preset.tokens),
    dark: strip('dark'),
    light: strip('light'),
  });
}

function initWizard() {
  _wizStep = 1;
  _wizPreset = null;
  _wizRun++;
  // Build the colour swatches once.
  const host = el('setup-swatches');
  if (host && !host.dataset.built) {
    host.dataset.built = '1';
    WIZ_PRESETS.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'setup-swatch'; b.dataset.preset = p.id;
      // The swatch is a bare colour: its name is what a screen reader announces and
      // what tells two close hues apart. The data-i18n-* keys let a language switch
      // rename it.
      const key = `wizard.preset.${p.id}`;
      const name = t(key, p.id);
      b.setAttribute('data-i18n-aria', key);
      b.setAttribute('data-i18n-title', key);
      b.setAttribute('aria-label', name);
      b.title = name;
      b.setAttribute('aria-pressed', 'false');
      b.style.cssText = `width:44px;height:44px;border-radius:50%;border:3px solid transparent;cursor:pointer;background:${p.tokens['--color-primary']}`;
      b.addEventListener('click', () => {
        _wizPreset = p;
        _markWizSwatch(p.id);
      });
      host.appendChild(b);
    });
  }
  _markWizSwatch(null);
  renderWizStep();
}

function renderWizStep() {
  document.querySelectorAll('.setup-step').forEach((s) => { s.style.display = (+s.getAttribute('data-step') === _wizStep) ? '' : 'none'; });
  document.querySelectorAll('.setup-dot').forEach((d) => { d.style.background = (+d.getAttribute('data-step') <= _wizStep) ? 'var(--color-primary,#00A654)' : 'var(--border-subtle,#333)'; });
  const subs = { 1: t('wizard.step1sub', 'Compte administrateur'), 2: t('wizard.step2sub', 'Identité'), 3: t('wizard.step3sub', 'Thème'), 4: t('wizard.step4sub', 'Textes'), 5: t('wizard.step5sub', 'Plugins') };
  const sub = el('setup-step-sub'); if (sub) sub.textContent = subs[_wizStep] || '';
  // Step 2 has nothing to go back to: the account of step 1 already exists.
  el('setup-back').style.display = _wizStep > 2 ? '' : 'none';
  el('setup-skip').style.display = _wizStep > 1 ? '' : 'none';
  el('setup-next').textContent = _wizStep >= 5 ? t('wizard.finish', 'Terminer') : t('wizard.next', 'Suivant');
  setupError('');
}

async function wizNext() {
  if (_wizBusy) return;
  if (_wizStep === 1) {
    const username = (el('setup-username').value || 'admin').trim() || 'admin';
    const p1 = el('setup-password').value || '';
    const p2 = el('setup-password2').value || '';
    if (p1.length < MIN_PASSWORD) { setupError(t('wizard.weak', `Mot de passe trop court (${MIN_PASSWORD} caractères minimum).`, { n: MIN_PASSWORD })); return; }
    if (p1 !== p2) { setupError(t('admin.setupMismatch', 'Les mots de passe ne correspondent pas.')); return; }
    const btn = el('setup-next'); btn.disabled = true; btn.innerHTML = `<span class="spinner spinner-sm"></span> ${t('admin.creating', 'Création…')}`;
    _wizBusy = true;
    let r;
    try {
      r = await apiFetchStatus(`${API_AUTH}?action=setup`, { method: 'POST', body: JSON.stringify({ username, password: p1 }) });
    } finally { _wizBusy = false; }
    btn.disabled = false; btn.textContent = t('wizard.next', 'Suivant');
    if (r.ok && r.data?.ok) { setCsrf(r.data.csrf || null); _wizUsername = r.data.username || username; _wizPassword = p1; _wizStep = 2; renderWizStep(); }
    else if (r.status === 409) setupError(t('admin.setupExists', 'Un mot de passe existe déjà. Rechargez la page pour vous connecter.'));
    else setupError(r.data?.error === 'weak_password' ? t('wizard.weak', `Mot de passe trop court (${MIN_PASSWORD} caractères minimum).`, { n: MIN_PASSWORD }) : t('admin.setupFailed', 'Échec de la création du mot de passe.'));
    return;
  }
  if (_wizStep < 5) {
    _wizStep++;
    renderWizStep();
    if (_wizStep === 3) _showWizThemeStep().catch(() => {});
    if (_wizStep === 5) _loadWizardPlugins();
    return;
  }
  await finishWizard();
}

function wizBack() { if (_wizStep > 2) { _wizStep--; renderWizStep(); } }

async function finishWizard({ skipPlugins = false } = {}) {
  if (_wizBusy) return;
  _wizBusy = true;
  for (const id of ['setup-skip', 'setup-back']) { const b = el(id); if (b) b.disabled = true; }
  const btn = el('setup-next'); btn.disabled = true; btn.innerHTML = `<span class="spinner spinner-sm"></span> ${t('wizard.finishing', 'Finalisation…')}`;
  try {
    const inst = (await apiFetch(`${API_SITE}?action=get&doc=instance`)) || {};
    const v = (id) => (el(id)?.value || '').trim();
    const name = v('setup-name'), org = v('setup-org'), ss = v('setup-spec-s'), sp = v('setup-spec-p'), tagline = v('setup-tagline'), copyright = v('setup-copyright');
    inst.brand = inst.brand || {};
    if (name) { inst.brand.name = name; inst.brand.shortName = name; inst.brand.productName = name; inst.brand.monogram = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'L3'; }
    if (org) { inst.brand.organization = org; inst.org = inst.org || {}; inst.org.name = org; }
    inst.specimen = inst.specimen || {};
    if (ss) inst.specimen.singular = ss;
    if (sp) inst.specimen.plural = sp;
    if (tagline) inst.brand.tagline = tagline;
    if (copyright) { inst.footer = inst.footer || {}; inst.footer.copyright = copyright; }
    // Only the fields this step wrote: a listed path missing from the body would be deleted.
    const paths = ['brand', 'specimen'].concat(org ? ['org.name'] : [], copyright ? ['footer.copyright'] : []);
    await apiFetchStatus(`${API_SITE}?action=save&doc=instance&merge=${encodeURIComponent(paths.join(','))}`, { method: 'POST', body: JSON.stringify(inst) });
    if (_wizPreset) {
      const theme = _wizThemeBody(await _fetchWizTheme(), _wizPreset);
      await apiFetchStatus(`${API_SITE}?action=save&doc=theme`, { method: 'POST', body: JSON.stringify(theme) });
    }
    try { if (typeof InstanceConfig !== 'undefined') { await InstanceConfig.load(); InstanceConfig.applyHead(); InstanceConfig.applyDom(); } } catch (_) {}
  } catch (_) { /* seeding is best-effort; the account is already created */ }
  try {
    if (!skipPlugins) await _installWizardPlugins();
    _wizPassword = '';
    toast(t('wizard.done', 'Installation terminée ✓'));
    enterApp(_wizUsername);
  } finally { _wizBusy = false; }
}

// ── First-run plugin picker (installs the selected first-party plugins) ─────────
const _PLACEMENT_LABEL = () => ({
  shaders: t('wizard.plShaders', 'Rendu'), channels: t('wizard.plChannels', 'Canaux'), tools: t('wizard.plTools', 'Outils'),
  studio: t('wizard.plStudio', 'Studio'),
});

async function _loadWizardPlugins() {
  const host = el('setup-plugins');
  if (!host) return;
  host.innerHTML = `<div class="adm-loading" style="padding:10px"><span class="spinner spinner-sm"></span> ${escHtml(t('wizard.pluginsLoading', 'Chargement du catalogue…'))}</div>`;
  const data = await apiFetch(`${API_ADMIN}?action=marketplace_catalog`);
  const plugins = (data && Array.isArray(data.plugins)) ? data.plugins : [];
  if (!plugins.length) {
    host.innerHTML = `<p class="adm-page-sub" style="padding:6px">${escHtml(t('wizard.pluginsNone', 'Catalogue indisponible — vous pourrez installer des plugins plus tard depuis l\'onglet Catalogue.'))}</p>`;
    return;
  }
  const labels = _PLACEMENT_LABEL();
  const byPlace = {};
  plugins.forEach((p) => { (byPlace[p.placement] = byPlace[p.placement] || []).push(p); });
  host.innerHTML = ['shaders', 'channels', 'tools', 'studio'].filter((pl) => byPlace[pl]).map((pl) => `
    <div style="margin-bottom:10px">
      <div style="font-size:11px;text-transform:uppercase;opacity:.6;margin:4px 0 3px">${escHtml(labels[pl] || pl)}</div>
      ${byPlace[pl].map((p) => {
        const disabled = p.compat === false;
        const checked = !disabled && (p.recommended || p.installed);
        return `<label style="display:flex;align-items:center;gap:8px;padding:3px 0;cursor:${disabled ? 'not-allowed' : 'pointer'};opacity:${disabled ? '.5' : '1'}">
          <input type="checkbox" class="wiz-plugin" value="${escHtml(p.id)}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
          <span style="flex:1">${escHtml(p.name || p.id)}${disabled ? ' <span style="opacity:.6">(' + escHtml(t('mkt.incompatible', 'incompatible')) + ')</span>' : ''}</span>
        </label>`;
      }).join('')}
    </div>`).join('');
}

async function _installWizardPlugins() {
  const boxes = [...document.querySelectorAll('#setup-plugins .wiz-plugin:checked')];
  if (!boxes.length) return;
  const prog = el('setup-plugins-progress');
  if (prog) prog.style.display = '';
  let done = 0, failed = 0, refusal = '';
  for (let i = 0; i < boxes.length; i++) {
    if (prog) prog.textContent = `${t('wizard.installing2', 'Installation des plugins…')} (${i + 1}/${boxes.length})`;
    const r = await apiFetchStatus(`${API_ADMIN}?action=install_plugin`, { method: 'POST', body: JSON.stringify({ id: boxes[i].value, password: _wizPassword }) });
    if ((r.ok && r.data?.ok) || r.data?.error === 'already_installed') done++;
    else { failed++; refusal = refusal || installErrorText(r.data?.error, r.data); }
  }
  if (prog) prog.textContent = t('wizard.installedN', '{n} plugin(s) installé(s).', { n: done }) + (failed ? ` (${failed} ${t('wizard.failed', 'échoué(s)')})` : '') + (refusal ? ' ' + refusal : '');
}

// ── Login ──────────────────────────────────────────────────────

// Only a 401 means "wrong user name or password": a fault of the server, a lost
// connection or a throttle must not make the operator retype a correct password.
function loginFailureText(r) {
  const throttled = throttleText(r.data);
  if (throttled) return throttled;
  if (r.status === 401) return t('admin.badCreds', 'Incorrect credentials.');
  if (r.status === 429) return t('admin.tooManyAttempts', 'Too many attempts. Try again later.');
  if (r.status === 0 || (r.status >= 200 && r.status < 300)) return t('admin.loginNetworkError', 'Cannot reach the server. Check the connection and try again.');
  return t('admin.loginServerError', 'The server could not process the sign-in (HTTP {status}). Try again, or check the server logs.', { status: r.status });
}

async function doLogin() {
  const username = (el('login-username').value || '').trim();
  const password = el('login-password').value || '';
  if (!username || !password) return;
  const err = el('login-error');
  err.style.display = 'none';
  const btn = el('btn-login');
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner spinner-sm"></span> ${t('admin.signingIn', 'Signing in…')}`;

  const r = await apiFetchStatus(`${API_AUTH}?action=login`, {
    method: 'POST', body: JSON.stringify({ username, password }),
  });
  const data = r.data;
  btn.disabled = false;
  btn.textContent = t('admin.signIn', 'Sign in');

  if (r.ok && data?.ok) {
    setCsrf(data.csrf || null);
    enterApp(username);
  } else {
    el('login-error-msg').textContent = loginFailureText(r);
    err.style.display = 'flex';
    el('login-password').value = '';
    el('login-password').focus();
  }
}

async function doLogout() {
  await apiFetch(`${API_AUTH}?action=logout`, { method: 'POST', body: '{}' });
  setCsrf(null);
  _appReady = false;
  _activeTab = null;
  // The operator already answered "continue without saving" (guardedLogout): the
  // edits are dropped, so the next sign-in reloads every tab from the server and
  // the login card is not held hostage by a beforeunload prompt.
  discardDirty();
  showGate('login');
}

// ── Tab routing ────────────────────────────────────────────────

async function ensureTabModule(tab) {
  if (tab.impl) return tab.impl;
  if (typeof tab.load !== 'function') { tab.impl = tab; return tab; }
  if (!tab._loading) {
    tab._loading = tab.load().then((impl) => { tab.impl = impl; return impl; })
      .finally(() => { tab._loading = null; });
  }
  return tab._loading;
}

/** An error card with Retry in place of a tab that failed to load or mount; the next attempt starts from a clean panel. */
function showTabFailure(id) {
  const tab = _tabs.get(id);
  if (tab) tab.mounted = false;
  toast(t('admin.tabLoadFailed', 'Could not load this tab. Reload the page.'), 'error');
  const panel = document.querySelector(`.adm-tabpanel[data-tab="${id}"]`);
  if (!panel) return;
  clearTabFailure(id);
  const box = document.createElement('div');
  box.className = 'adm-tab-failure adm-loading';
  box.setAttribute('role', 'alert');
  box.innerHTML = `<p class="adm-muted">${escHtml(t('admin.tabLoadFailed', 'Could not load this tab. Reload the page.'))}</p>
    <button type="button" class="adm-btn">${escHtml(t('admin.retry', 'Retry'))}</button>`;
  box.querySelector('button').addEventListener('click', () => {
    box.remove();
    if (tab) { tab.impl = undefined; }
    switchTab(id, true);
  });
  panel.prepend(box);
}

function clearTabFailure(id) {
  document.querySelectorAll(`.adm-tabpanel[data-tab="${id}"] > .adm-tab-failure`).forEach((n) => n.remove());
}

function switchTab(id, force = false) {
  if (!_tabs.has(id)) id = 'datasets';
  if (!force && id === _activeTab) { closeMobileSidebar(); return true; }

  // Guard: leaving a tab that holds unsaved edits (each editing tab registers its
  // own guard on the bus, so the question is about the tab being left).
  if (!force && _activeTab !== null && _activeTab !== id && isDirty(_activeTab)) {
    const ok = confirm(t('admin.confirmDiscard', 'Modifications non sauvegardées. Continuer sans sauvegarder ?'));
    if (!ok) {
      if (location.hash !== `#${_activeTab}`) history.replaceState(null, '', `#${_activeTab}`);
      return false;
    }
    // Answering yes THROWS the edits away — asking again on the next tab click
    // would mean the answer was never honoured.
    discardDirty(_activeTab);
  }

  _activeTab = id;
  if (location.hash !== `#${id}`) {
    // Avoid feedback loop with the hashchange listener.
    history.replaceState(null, '', `#${id}`);
  }

  document.querySelectorAll('.adm-nav-item[data-tab]').forEach((b) =>
    b.classList.toggle('active', b.dataset.tab === id));
  document.querySelectorAll('.adm-tabpanel').forEach((p) =>
    p.classList.toggle('active', p.dataset.tab === id));

  const tab = _tabs.get(id);
  paintTopbarTitle(tab);

  if (tab) {
    ensureTabModule(tab).then((impl) => {
      // The operator may have moved on while the module was downloading.
      if (_activeTab !== id) return;
      if (!tab.mounted) {
        try { impl.mount?.(); tab.mounted = true; clearTabFailure(id); }
        catch (e) {
          console.error('Admin tab failed to mount:', id, e);
          showTabFailure(id);
          return;
        }
      }
      try { impl.activate?.(); } catch (e) { console.error(e); }
      refreshIcons();
    }).catch((e) => {
      console.error('Admin tab failed to load:', id, e);
      showTabFailure(id);
    });
  }
  closeMobileSidebar();
  refreshIcons();
  return true;
}

/** Topbar breadcrumb: the sidebar group holding the tab (none for a page without an entry), then its title. */
function paintTopbarTitle(tab) {
  const titleEl = el('topbar-tab-title');
  if (titleEl && tab) {
    titleEl.setAttribute('data-i18n', tab.titleKey);
    titleEl.textContent = t(tab.titleKey, tab.titleDefault);
  }
  const groupEl = el('topbar-tab-group');
  if (!groupEl) return;
  const label = tab && document.querySelector(`.adm-nav-group .adm-nav-item[data-tab="${tab.id}"]`)
    ?.closest('.adm-nav-group')?.querySelector('.adm-nav-group-label');
  const key = label?.getAttribute('data-i18n');
  if (key) {
    groupEl.setAttribute('data-i18n', key);
    groupEl.textContent = t(key, label.textContent);
  } else {
    groupEl.removeAttribute('data-i18n');
    groupEl.textContent = '';
  }
}

// ── Import guard: don't let a navigation silently kill a transfer ─────────────
// Two different mechanisms, because the browser only lets us own one of them:
//
//   * an IN-APP navigation (the Explorer link in the sidebar, logging out, any
//     other link out of the panel) is ours to intercept — we show the real
//     overlay, pause the transfer, and only then leave;
//   * a real close/reload/URL change is NOT ours: `beforeunload` may only ask the
//     browser to show ITS OWN generic prompt. A custom overlay cannot be rendered
//     there, and no API can pause the worker after the decision is made. So we
//     flag the prompt and pause pre-emptively — worst case the operator stays and
//     clicks Resume, which costs nothing because the server holds the progress.
//
// Either way nothing is lost: every acknowledged chunk is already on disk, and
// re-dropping the same folder resumes from the exact missing-chunk list.

let _exitTarget = null;
let _guardBound = false;

function bindUploadGuard() {
  // enterApp() runs again after a logout/login round trip; binding twice would
  // fire the leave handler (and doLogout) twice per click.
  if (_guardBound) return;
  _guardBound = true;

  // A folder dropped slightly OFF the dropzone would otherwise be opened by the
  // browser as a navigation — replacing the admin panel with a raw file listing
  // and killing any transfer in flight. Swallow drops everywhere except the
  // import dropzone, which stops the event before it reaches the document.
  ['dragover', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => {
    if (e.target.closest?.('#upl-drop')) return;
    e.preventDefault();
    if (ev === 'drop') e.dataTransfer.dropEffect = 'none';
  }));

  window.addEventListener('beforeunload', (e) => {
    if (!Upload.hasUnfinishedWork()) return;
    Upload.pause();
    e.preventDefault();
    e.returnValue = '';
  });

  // Intercept in-app links that leave the panel while a transfer is running.
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (!link || !Upload.hasUnfinishedWork()) return;
    const href = link.getAttribute('href') || '';
    if (href.startsWith('#') || link.target === '_blank') return;
    e.preventDefault();
    openExitOverlay(() => { window.location.href = link.href; });
  }, true);

  el('upl-exit-stay')?.addEventListener('click', closeExitOverlay);
  el('upl-exit-leave')?.addEventListener('click', () => {
    Upload.pause();
    const go = _exitTarget;
    closeExitOverlay();
    if (typeof go === 'function') go();
  });
  // On the document, not the overlay: focus can legitimately sit outside it
  // (the browser may keep it on the element that was clicked), and Escape must
  // still dismiss.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!el('upload-exit-overlay')?.hidden) { closeExitOverlay(); return; }
    // A dialog that consumed the Escape (preventDefault) keeps the drawer as it is.
    if (!e.defaultPrevented && el('adm-sidebar')?.classList.contains('open')) closeMobileSidebar({ restoreFocus: true });
  });
}

let _releaseExitOverlay = null;

function openExitOverlay(onLeave) {
  const overlay = el('upload-exit-overlay');
  if (!overlay) { onLeave?.(); return; }
  _exitTarget = onLeave;
  overlay.hidden = false;
  refreshIcons(overlay);
  if (_releaseExitOverlay) return;   // already open: only the destination changed
  _releaseExitOverlay = modalize(overlay, {
    labelledBy: 'upl-exit-title',
    describedBy: 'upl-exit-body',
    initialFocus: el('upl-exit-stay'),
    container: overlay.querySelector('.upl-exit-card'),
  });
}

function closeExitOverlay() {
  const overlay = el('upload-exit-overlay');
  if (overlay) overlay.hidden = true;
  _exitTarget = null;
  const release = _releaseExitOverlay;
  _releaseExitOverlay = null;
  if (release) release();
}

/** Logout must not orphan a transfer — the session it authenticates is its own. */
function guardedLogout() {
  if (isDirty() && !confirm(t('admin.confirmDiscard', 'Modifications non sauvegardées. Continuer sans sauvegarder ?'))) return;
  if (!Upload.hasUnfinishedWork()) { doLogout(); return; }
  openExitOverlay(() => doLogout());
}

// ── Sidebar collapse + mobile drawer ───────────────────────────

function loadCollapsed() { return storageGet('adm-sidebar-collapsed') === '1'; }
function applyCollapsed(on) {
  el('adm-sidebar').classList.toggle('collapsed', on);
  const ic = el('collapse-icon');
  if (ic) { ic.setAttribute('data-lucide', on ? 'panel-left-open' : 'panel-left-close'); refreshIcons(); }
  // The button says what it will do; data-i18n follows so a language switch keeps it.
  const label = el('btn-collapse')?.querySelector('.adm-nav-label');
  if (label) {
    const key = on ? 'admin.expand' : 'admin.collapse';
    label.setAttribute('data-i18n', key);
    label.textContent = on ? t(key, 'Déplier') : t(key, 'Réduire');
  }
  syncNavTitles();
  storageSet('adm-sidebar-collapsed', on ? '1' : '0');
}
function toggleCollapsed() { applyCollapsed(!el('adm-sidebar').classList.contains('collapsed')); }

/**
 * Collapsed, the rail shows icons alone (two tabs even share one): each item gets its
 * label as a hover tooltip. Its accessible name stays the visually hidden label.
 */
function syncNavTitles() {
  const sidebar = el('adm-sidebar');
  if (!sidebar) return;
  const collapsed = sidebar.classList.contains('collapsed');
  sidebar.querySelectorAll('.adm-nav-item').forEach((item) => {
    const text = (item.querySelector('.adm-nav-label')?.textContent || '').trim();
    if (collapsed && text) item.setAttribute('title', text);
    else item.removeAttribute('title');
  });
}

function openMobileSidebar() {
  const sidebar = el('adm-sidebar');
  sidebar.classList.add('open');
  el('sidebar-overlay').classList.add('show');
  el('btn-mobile-menu')?.setAttribute('aria-expanded', 'true');
  // After the class has made the drawer visible again (a hidden element takes no focus).
  setTimeout(() => {
    if (!sidebar.classList.contains('open')) return;
    (sidebar.querySelector('.adm-nav-item.active') || sidebar.querySelector('.adm-nav-item'))?.focus();
  }, 0);
}

/**
 * Close the drawer. Focus goes back to the menu button only when the operator
 * dismissed it (Escape, the backdrop): picking a tab leaves focus on that tab.
 */
function closeMobileSidebar({ restoreFocus = false } = {}) {
  const sidebar = el('adm-sidebar');
  if (!sidebar?.classList.contains('open')) return;
  sidebar.classList.remove('open');
  el('sidebar-overlay')?.classList.remove('show');
  const btn = el('btn-mobile-menu');
  btn?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) btn?.focus();
}

// ── Theme ──────────────────────────────────────────────────────

function loadTheme() { return storageGet('adm-theme') || 'dark'; }
function applyTheme(mode) {
  document.documentElement.setAttribute('data-theme', mode);
  const ic = el('theme-icon');
  if (ic) { ic.setAttribute('data-lucide', mode === 'light' ? 'sun' : 'moon'); refreshIcons(); }
  storageSet('adm-theme', mode);
}
function toggleTheme() { applyTheme(loadTheme() === 'light' ? 'dark' : 'light'); }

// ── Language ───────────────────────────────────────────────────

async function switchLanguage(lang) {
  if (!I18n || !I18n.setLanguage) return;
  await I18n.setLanguage(lang);   // re-applies data-i18n* across the DOM
  if (Utils) { Utils.closeDropdowns?.(); Utils.populateLanguageMenu?.(switchLanguage); }
  el('lang-dropdown')?.classList.remove('open');
  // Refresh the active tab's JS-built (inline-t) content.
  const tab = _tabs.get(_activeTab);
  const impl = tab?.impl || (typeof tab?.load === 'function' ? null : tab);
  try { (impl?.relabel || impl?.activate)?.call(impl); } catch (_) {}
  paintTopbarTitle(tab);
  syncNavTitles();
  refreshIcons();
}

// ── Wiring ─────────────────────────────────────────────────────

function bindChrome() {
  // Gates
  // A submitted <form> (Enter in either field, or the button) is what lets the browser's
  // password manager store and fill the user name along with the password.
  el('login-form')?.addEventListener('submit', (e) => { e.preventDefault(); doLogin(); });
  el('setup-next')?.addEventListener('click', wizNext);
  el('setup-back')?.addEventListener('click', wizBack);
  el('setup-skip')?.addEventListener('click', () => finishWizard({ skipPlugins: _wizStep === 5 }));
  el('setup-password2')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') wizNext(); });

  // Nav
  document.querySelectorAll('.adm-nav-item[data-tab]').forEach((b) =>
    b.addEventListener('click', () => switchTab(b.dataset.tab)));
  window.addEventListener('hashchange', () => {
    if (!_appReady) return;
    const id = (location.hash || '#datasets').replace('#', '');
    if (_tabs.has(id)) switchTab(id);
  });

  // Sidebar / mobile
  el('btn-collapse')?.addEventListener('click', toggleCollapsed);
  el('btn-mobile-menu')?.addEventListener('click', openMobileSidebar);
  el('sidebar-overlay')?.addEventListener('click', () => closeMobileSidebar({ restoreFocus: true }));

  // Topbar
  el('btn-theme')?.addEventListener('click', toggleTheme);
  el('btn-logout')?.addEventListener('click', guardedLogout);

  // Language dropdown open/close
  const dd = el('lang-dropdown');
  el('btn-lang')?.addEventListener('click', (e) => { e.stopPropagation(); dd?.classList.toggle('open'); });
  document.addEventListener('click', (e) => { if (dd && !dd.contains(e.target)) dd.classList.remove('open'); });
}

export async function boot() {
  // Instance config first so I18n.t() sees the brand/specimen tokens and the
  // admin head/brand reflect the operator's identity. InstanceConfig is a
  // global-lexical binding from the classic instance-config.js loaded before
  // this module (same access path as I18n/Utils).
  if (typeof InstanceConfig !== 'undefined') { try { await InstanceConfig.load(); } catch (_) {} }
  // The auth probe does not depend on the translations: start it now.
  const authProbe = apiFetch(`${API_AUTH}?action=status`);
  if (I18n?.init) { try { await I18n.init(); } catch (_) {} }
  if (typeof InstanceConfig !== 'undefined') {
    try { InstanceConfig.applyHead(); InstanceConfig.applyDom(); } catch (_) {}
  }
  setUnauthorizedHandler(() => {
    if (!_appReady) return;
    // A background request (autosave retry, upload probe) answering 401 while the
    // operator is already at the login card must not re-show it: that steals the
    // focus back to the username field in the middle of typing the password.
    if (el('login-screen')?.style.display === 'flex') return;
    showGate('login');
    // The working tabs stay mounted behind the gate: signing in again resumes
    // them with their unsaved edits.
    const msg = el('login-error-msg'), box = el('login-error');
    if (msg && box && isDirty()) {
      msg.textContent = t('admin.sessionExpiredKept', 'Session expirée — vos modifications non enregistrées sont conservées. Reconnectez-vous pour continuer.');
      box.style.display = 'flex';
    }
  });
  setNavigator(switchTab);
  applyTheme(loadTheme());
  applyCollapsed(loadCollapsed());
  bindChrome();
  refreshIcons();
  await checkAuth(await authProbe);
}
