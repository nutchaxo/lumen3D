/* Admin › Updates › "Update source" card (web 1.98.0).
 *
 * The host follows ONE update channel: the official repository or a fork. This card
 * shows which, and drives the switch:
 *   1. `fork_probe` {url} — the server reads the fork's identity (fork.json, proven by
 *      the fork's own signed SHA256SUMS), compares its frozen core with the official
 *      release it is based on, and lists the plugins the switch disables. Nothing
 *      changes on the host.
 *   2. The operator reads the report (warnings in red, key fingerprints to compare
 *      with what the fork's author published), types the fork's name and the admin
 *      password: `fork_switch` re-checks everything server-side, records the channel
 *      and starts the FORCED reinstall. The Updates tab then shows its progress like
 *      any update (`onUpdateStarted`).
 *   3. `official_switch` goes back the same way; `channel_cancel` undoes a switch
 *      whose reinstall did not complete.
 * Rules for the forks themselves: FORK-RULES.md at the root of the repository.
 */

import { API_ADMIN, t, escHtml, apiFetch, apiFetchStatus, toast, el, refreshIcons } from './shared.js';

let _state = null;        // update_channel answer
let _view = 'summary';    // summary | fork-input | fork-report | official-confirm
let _probe = null;        // fork_probe answer shown in the report
let _url = '';
// What the operator typed: the tab re-renders on every background load (update
// check, stale-code recheck…), so the fields are drawn from here, never only the DOM.
let _draft = { url: '', name: '', password: '', keep: false };
function clearDraft() { _draft = { url: _draft.url, name: '', password: '', keep: false }; }
let _busy = false;
let _hooks = { onUpdateStarted: null, onChanged: null };

const WARNING_KEYS = {
  not_github_fork: ['admin.forkWarnNotFork', "GitHub does not list this repository as a fork of the official one. Its code may share nothing with Lumen3D."],
  downgrade: ['admin.forkWarnDowngrade', 'This fork is OLDER than the version installed here. Datasets converted by the newer version may not open any more.'],
  frozen_modified: ['admin.forkWarnFrozen', 'This fork modified the frozen core of the platform (updater, signature checks, plugin gates or security policy):'],
  frozen_unavailable: ['admin.forkWarnFrozenUnknown', 'The frozen core of this fork could not be compared with the official release (no reference published).'],
  plugins_disabled: ['admin.forkWarnPlugins', 'These installed plugins become incompatible and stop loading:'],
  no_render_mode: ['admin.forkWarnNoShader', 'No render mode would remain: the 3D viewer shows nothing until a render mode from the fork is installed (or an official one is forced).'],
};

const PROBE_ERRORS = {
  bad_repo_url: ['admin.forkErrUrl', 'Not a GitHub repository address (https://github.com/owner/repository).'],
  official_repo: ['admin.forkErrOfficial', 'This is the official repository: use “Back to the official repository”.'],
  not_found: ['admin.forkErrNotFound', 'Repository not found on GitHub (private, renamed or deleted).'],
  no_release: ['admin.forkErrNoRelease', 'This repository has published no release.'],
  no_fork_identity: ['admin.forkErrNoIdentity', 'Its latest release carries no fork.json: it is not a Lumen3D fork release.'],
  bad_fork_identity: ['admin.forkErrBadIdentity', 'Its fork.json is malformed.'],
  repo_mismatch: ['admin.forkErrRepoMismatch', 'Its fork.json names another repository.'],
  unsigned_release: ['admin.forkErrUnsigned', 'Its release is not signed (no SHA256SUMS.sig).'],
  signature_invalid: ['admin.forkErrSignature', 'Its release signature does not match the key its fork.json declares.'],
  no_checksums: ['admin.forkErrNoSums', 'Its release has no SHA256SUMS.'],
  asset_unverified: ['admin.forkErrAsset', 'A file of its release does not match the signed checksums.'],
  asset_missing: ['admin.forkErrAsset', 'A file of its release does not match the signed checksums.'],
  unverifiable_release: ['admin.forkErrNoZip', 'Its release has no archive the updater can verify.'],
  fork_too_old: ['admin.forkErrTooOld', 'This fork is based on a version older than 1.98.0, which cannot follow an update channel.'],
  bad_tag: ['admin.forkErrTag', 'Its latest release is not tagged vX.Y.Z.'],
  rate_limited: ['admin.forkErrRate', 'GitHub API limit reached: try again in a few minutes.'],
  unreachable: ['admin.forkErrUnreachable', 'GitHub could not be reached.'],
  identity_changed: ['admin.forkErrChanged', 'The fork changed since the analysis: analyse it again.'],
  confirm_mismatch: ['admin.forkErrConfirm', 'The name typed does not match.'],
  bad_password: ['admin.forkErrPassword', 'Wrong password.'],
  update_running: ['admin.forkErrBusy', 'An update is running: wait for it to finish.'],
  already_official: ['admin.forkErrAlreadyOfficial', 'This host already follows the official repository.'],
  not_pending: ['admin.forkErrNotPending', 'No switch is pending.'],
  edition_in_use: ['admin.forkErrEditionInUse', 'Another fork with the same name is installed here: go back to the official repository first.'],
  partial_switch: ['admin.forkErrPartial', 'The reinstall already replaced part of the files: it can no longer be cancelled. Run the reinstall again to finish it.'],
  channel_write_failed: ['admin.forkErrWrite', 'The update source could not be saved: check that the server can write to its api/ folder.'],
  sodium_unavailable: ['admin.forkErrSodium', 'This PHP server cannot check signatures (the sodium extension is missing): ask the host to enable it.'],
  too_many_attempts: ['admin.forkErrTooMany', 'Too many attempts: wait before trying again.'],
};

function errText(code) {
  const e = PROBE_ERRORS[code];
  return e ? t(e[0], e[1]) : t('admin.forkErrGeneric', 'The operation failed ({code}).', { code }).replace('{code}', code || '?');
}

/** A sentence with the exact word to type shown as code: field labels are upper-cased
 *  by the admin stylesheet, and the word must be typed as it is. */
function withCode(sentence, token, word) {
  const i = sentence.indexOf(token);
  const code = `<code class="adm-chan-word">${escHtml(word)}</code>`;
  if (i < 0) return `${escHtml(sentence)} ${code}`;
  return `${escHtml(sentence.slice(0, i))}${code}${escHtml(sentence.slice(i + token.length))}`;
}

function chip(label, value, mono = false) {
  if (value == null || value === '') return '';
  return `<div class="adm-chan-kv"><span class="adm-chan-k">${escHtml(label)}</span><span class="adm-chan-v${mono ? ' adm-mono' : ''}">${escHtml(value)}</span></div>`;
}

function summaryHtml() {
  const s = _state;
  if (!s) return `<div class="adm-update-state adm-checking"><span class="spinner spinner-sm"></span> ${escHtml(t('admin.checking', 'Chargement…'))}</div>`;
  const pending = s.pending ? `
    <div class="adm-chan-alert is-warn"><i data-lucide="alert-triangle"></i><div>
      <b>${escHtml(t('admin.channelPendingTitle', 'Switch pending'))}</b> —
      ${escHtml(s.channel === 'fork'
        ? t('admin.channelPendingFork', 'This host now follows the fork “{name}”, but its full reinstall has not completed: the code installed is still the previous one.', { name: s.fork?.name || '' }).replace('{name}', s.fork?.name || '')
        : t('admin.channelPendingOfficial', 'This host now follows the official repository again, but the reinstall has not completed: the code installed is still the fork’s.'))}
      <div class="adm-update-actions">
        <button class="adm-btn adm-btn-accent adm-btn-sm" data-chan="reinstall"><i data-lucide="refresh-cw"></i> ${escHtml(t('admin.channelReinstallNow', 'Reinstall now'))}</button>
        ${s.canCancel ? `<button class="adm-btn adm-btn-ghost adm-btn-sm" data-chan="cancel"><i data-lucide="undo-2"></i> ${escHtml(t('admin.channelCancel', 'Cancel the switch'))}</button>` : ''}
      </div></div></div>` : '';
  if (s.channel === 'fork' && s.fork) {
    return `${pending}
      <div class="adm-chan-head"><span class="adm-chan-badge is-fork"><i data-lucide="git-fork"></i> ${escHtml(t('admin.channelFork', 'Fork'))}</span>
        <b>${escHtml(s.fork.name)}</b> <a href="https://github.com/${escHtml(s.fork.repo)}" target="_blank" rel="noopener noreferrer" class="adm-muted">${escHtml(s.fork.repo)}</a></div>
      <div class="adm-chan-grid">
        ${chip(t('admin.channelVersionShown', 'Version shown'), s.displayVersion)}
        ${chip(t('admin.channelBase', 'Based on official'), s.fork.base ? `v${s.fork.base}` : '')}
        ${chip(t('admin.channelReleaseKey', 'Release key'), s.fork.fingerprint, true)}
        ${chip(t('admin.channelCatalogKey', 'Plugin catalog key'), s.fork.marketplaceFingerprint, true)}
      </div>
      <div class="adm-chan-alert is-info"><i data-lucide="info"></i><div>${escHtml(t('admin.channelForkInfo', 'Official updates and official plugins are no longer received. Plugins come from the fork’s catalog; an official plugin runs only if you force it (unsupported).'))}</div></div>
      ${_busy ? '' : `<div class="adm-update-actions">
        <button class="adm-btn adm-btn-ghost adm-btn-sm" data-chan="fork-input"><i data-lucide="git-fork"></i> ${escHtml(t('admin.channelChangeFork', 'Change fork…'))}</button>
        <button class="adm-btn adm-btn-ghost adm-btn-sm" data-chan="official-confirm"><i data-lucide="home"></i> ${escHtml(t('admin.channelBackOfficial', 'Back to the official repository…'))}</button>
      </div>`}`;
  }
  return `${pending}
    <div class="adm-chan-head"><span class="adm-chan-badge is-official"><i data-lucide="badge-check"></i> ${escHtml(t('admin.channelOfficial', 'Official'))}</span>
      <a href="https://github.com/${escHtml(s.official?.repo || s.repo)}" target="_blank" rel="noopener noreferrer" class="adm-muted">${escHtml(s.official?.repo || s.repo)}</a></div>
    <div class="adm-chan-grid">
      ${chip(t('admin.channelReleaseKey', 'Release key'), s.official?.fingerprint, true)}
      ${s.installedEdition && s.installedEdition !== 'official' ? chip(t('admin.channelInstalledEdition', 'Installed edition'), s.installedEdition) : ''}
    </div>
    ${_busy ? '' : `<div class="adm-update-actions">
      <button class="adm-btn adm-btn-ghost adm-btn-sm" data-chan="fork-input"><i data-lucide="git-fork"></i> ${escHtml(t('admin.channelUseFork', 'Update from a fork…'))}</button>
    </div>`}`;
}

function forkInputHtml() {
  return `
    <div class="adm-chan-panel">
      <label class="adm-field"><span class="adm-field-label">${escHtml(t('admin.forkUrlLabel', 'Address of the fork on GitHub'))}</span>
        <input class="adm-field-input" id="chan-fork-url" type="url" inputmode="url" autocomplete="off" spellcheck="false"
               placeholder="https://github.com/owner/lumen3D" value="${escHtml(_draft.url || _url)}"></label>
      <div class="adm-chan-alert is-info"><i data-lucide="info"></i><div>${escHtml(t('admin.forkProbeInfo', 'The analysis only reads: it checks the fork’s signature and identity, compares it with the official platform and lists what would change. Nothing is installed.'))}</div></div>
      <div class="adm-update-actions">
        <button class="adm-btn adm-btn-accent adm-btn-sm" data-chan="probe" ${_busy ? 'disabled' : ''}>${_busy ? '<span class="spinner spinner-sm"></span>' : '<i data-lucide="search"></i>'} ${escHtml(t('admin.forkAnalyse', 'Analyse'))}</button>
        <button class="adm-btn adm-btn-ghost adm-btn-sm" data-chan="summary" ${_busy ? 'disabled' : ''}>${escHtml(t('admin.cancel', 'Cancel'))}</button>
      </div>
    </div>`;
}

function warningItem(code, extra = '') {
  const w = WARNING_KEYS[code];
  if (!w) return '';
  return `<li class="adm-chan-warn"><i data-lucide="alert-octagon"></i><div>${escHtml(t(w[0], w[1]))}${extra}</div></li>`;
}

function reportHtml() {
  const p = _probe;
  const id = p.identity;
  const frozen = p.frozen || {};
  const frozenList = [...(frozen.modified || []), ...(frozen.missing || [])];
  const plugins = p.plugins?.disabled || [];
  const warnings = Array.isArray(p.warnings) ? p.warnings : [];
  const extra = (code) => {
    if (code === 'frozen_modified') {
      return `<ul class="adm-chan-units">${frozenList.map((u) => `<li class="adm-mono">${escHtml(u)}</li>`).join('')}</ul>`;
    }
    if (code === 'plugins_disabled') {
      return `<ul class="adm-chan-units">${plugins.map((x) => `<li>${escHtml(x.name)} <span class="adm-muted">(${escHtml(x.edition)})</span></li>`).join('')}</ul>`;
    }
    return '';
  };
  return `
    <div class="adm-chan-panel">
      <div class="adm-chan-head"><span class="adm-chan-badge is-fork"><i data-lucide="git-fork"></i> ${escHtml(id.name)}</span>
        <a href="${escHtml(p.htmlUrl)}" target="_blank" rel="noopener noreferrer">${escHtml(p.repo)}</a>
        ${p.isFork ? `<span class="adm-tag adm-tag-ok">${escHtml(t('admin.forkIsFork', 'GitHub fork of the official repository'))}</span>` : ''}</div>
      <div class="adm-chan-grid">
        ${chip(t('admin.forkLatest', 'Release to install'), p.displayVersion)}
        ${chip(t('admin.forkCurrent', 'Installed now'), p.currentLabel)}
        ${chip(t('admin.channelBase', 'Based on official'), `v${id.base}`)}
        ${chip(t('admin.forkFrozenState', 'Frozen core'), frozen.status === 'clean' ? t('admin.forkFrozenClean', 'identical to the official release') : frozen.status === 'modified' ? t('admin.forkFrozenModified', '{n} unit(s) modified', { n: frozenList.length }).replace('{n}', frozenList.length) : t('admin.forkFrozenUnknown', 'not comparable'))}
      </div>
      <div class="adm-chan-keys">
        <div>${escHtml(t('admin.forkKeyCompare', 'Compare these fingerprints with the ones the fork’s author published (README, website): they are what every future release of this fork will be checked against.'))}</div>
        ${chip(t('admin.channelReleaseKey', 'Release key'), p.fingerprint, true)}
        ${chip(t('admin.channelCatalogKey', 'Plugin catalog key'), p.marketplaceFingerprint, true)}
      </div>
      <ul class="adm-chan-warnings">
        <li class="adm-chan-warn"><i data-lucide="alert-octagon"></i><div>${escHtml(t('admin.forkWarnCode', 'The fork’s code runs on this server with full rights (Python/PHP): switch only to a fork whose author you trust.'))}</div></li>
        <li class="adm-chan-warn"><i data-lucide="alert-octagon"></i><div>${escHtml(t('admin.forkWarnUpdates', 'Official updates stop. Every file of the platform is reinstalled from the fork, even if its version number is the same; the version is then shown as {v}.', { v: p.displayVersion }).replace('{v}', p.displayVersion))}</div></li>
        <li class="adm-chan-warn"><i data-lucide="alert-octagon"></i><div>${escHtml(t('admin.forkWarnOfficialPlugins', 'Official plugins become incompatible. You can force them later, one by one, with an “unsupported” badge.'))}</div></li>
        ${warnings.map((w) => warningItem(w, extra(w))).join('')}
      </ul>
      ${p.notes ? `<details class="adm-chan-notes"><summary>${escHtml(t('admin.forkNotes', 'Release notes of the fork'))}</summary><pre>${escHtml(p.notes)}</pre></details>` : ''}
      ${plugins.length ? `<label class="adm-chan-check"><input type="checkbox" id="chan-keep-plugins" ${_draft.keep ? 'checked' : ''}>
        <span>${escHtml(t('admin.forkKeepPlugins', 'Keep the installed plugins running anyway (forced, unsupported by the fork)'))}</span></label>` : ''}
      <div class="adm-chan-confirm">
        <label class="adm-field"><span class="adm-field-label">${withCode(t('admin.forkTypeName', 'Type the fork’s name to confirm: {name}'), '{name}', id.name)}</span>
          <input class="adm-field-input" id="chan-confirm-name" autocomplete="off" spellcheck="false" value="${escHtml(_draft.name)}"></label>
        <label class="adm-field"><span class="adm-field-label">${escHtml(t('admin.forkPassword', 'Admin password'))}</span>
          <input class="adm-field-input" id="chan-password" type="password" autocomplete="current-password" value="${escHtml(_draft.password)}"></label>
      </div>
      <div class="adm-update-actions">
        <button class="adm-btn adm-chan-danger adm-btn-sm" data-chan="switch" ${_busy ? 'disabled' : ''}>${_busy ? '<span class="spinner spinner-sm"></span>' : '<i data-lucide="git-fork"></i>'} ${escHtml(t('admin.forkSwitch', 'Switch to this fork and reinstall'))}</button>
        <button class="adm-btn adm-btn-ghost adm-btn-sm" data-chan="summary" ${_busy ? 'disabled' : ''}>${escHtml(t('admin.cancel', 'Cancel'))}</button>
      </div>
    </div>`;
}

function officialConfirmHtml() {
  const impact = _state?.officialImpact || null;
  const off = Array.isArray(impact?.disabled) ? impact.disabled : [];
  return `
    <div class="adm-chan-panel">
      <ul class="adm-chan-warnings">
        <li class="adm-chan-warn"><i data-lucide="alert-octagon"></i><div>${escHtml(t('admin.officialWarnReinstall', 'The latest official release is installed whatever its number: every file of the fork is replaced or removed.'))}</div></li>
        <li class="adm-chan-warn"><i data-lucide="alert-octagon"></i><div>${escHtml(t('admin.officialWarnPlugins', 'The fork’s plugins become incompatible (they can be forced, unsupported). Official plugins work again.'))}</div></li>
        ${off.length ? warningItem('plugins_disabled', `<ul class="adm-chan-units">${off.map((x) => `<li>${escHtml(x.name)} <span class="adm-muted">(${escHtml(x.edition)})</span></li>`).join('')}</ul>`) : ''}
        ${impact && impact.renderModeLeft === false ? `<li class="adm-chan-warn"><i data-lucide="alert-octagon"></i><div>${escHtml(t('admin.officialWarnNoShader', 'No render mode would remain: the 3D viewer shows nothing until an official render mode is installed from the marketplace.'))}</div></li>` : ''}
      </ul>
      <div class="adm-chan-confirm">
        <label class="adm-field"><span class="adm-field-label">${withCode(t('admin.officialType', 'Type official to confirm'), 'official', 'official')}</span>
          <input class="adm-field-input" id="chan-confirm-name" autocomplete="off" spellcheck="false" value="${escHtml(_draft.name)}"></label>
        <label class="adm-field"><span class="adm-field-label">${escHtml(t('admin.forkPassword', 'Admin password'))}</span>
          <input class="adm-field-input" id="chan-password" type="password" autocomplete="current-password" value="${escHtml(_draft.password)}"></label>
      </div>
      <div class="adm-update-actions">
        <button class="adm-btn adm-chan-danger adm-btn-sm" data-chan="official-switch" ${_busy ? 'disabled' : ''}>${_busy ? '<span class="spinner spinner-sm"></span>' : '<i data-lucide="home"></i>'} ${escHtml(t('admin.officialSwitch', 'Return to the official repository and reinstall'))}</button>
        <button class="adm-btn adm-btn-ghost adm-btn-sm" data-chan="summary" ${_busy ? 'disabled' : ''}>${escHtml(t('admin.cancel', 'Cancel'))}</button>
      </div>
    </div>`;
}

export function channelCardHtml() {
  let body;
  if (_view === 'fork-input') body = forkInputHtml();
  else if (_view === 'fork-report' && _probe) body = reportHtml();
  else if (_view === 'official-confirm') body = officialConfirmHtml();
  else body = summaryHtml();
  return `
    <div class="adm-card" style="margin-top:18px" id="channel-card">
      <div class="adm-card-head"><i data-lucide="git-branch"></i><span>${escHtml(t('admin.channelTitle', 'Update source'))}</span></div>
      <div class="adm-card-body" id="channel-body">${body}</div>
    </div>`;
}

function repaint() {
  const body = el('channel-body');
  if (!body) return;
  const holder = document.createElement('div');
  holder.innerHTML = channelCardHtml();
  const fresh = holder.querySelector('#channel-body');
  body.innerHTML = fresh ? fresh.innerHTML : '';
  refreshIcons(body);
}

async function probe() {
  const input = el('chan-fork-url');
  _url = input ? input.value.trim() : _url;
  if (!_url) { input?.focus(); return; }
  _busy = true; repaint();
  const r = await apiFetchStatus(`${API_ADMIN}?action=fork_probe`, { method: 'POST', body: JSON.stringify({ url: _url }) });
  _busy = false;
  if (r.ok && r.data && r.data.identityHash) {
    _probe = r.data;
    _view = 'fork-report';
    clearDraft();
  } else {
    toast(errText(r.data?.error) + (r.data?.reason ? ` (${r.data.reason})` : ''), 'error');
  }
  repaint();
}

async function switchToFork() {
  const name = el('chan-confirm-name')?.value.trim() || '';
  const password = el('chan-password')?.value || '';
  if (name !== _probe.identity.name) { toast(errText('confirm_mismatch'), 'error'); return; }
  if (!password) { el('chan-password')?.focus(); return; }
  _busy = true; repaint();
  const r = await apiFetchStatus(`${API_ADMIN}?action=fork_switch`, {
    method: 'POST',
    body: JSON.stringify({ url: _url, identityHash: _probe.identityHash, confirmName: name, password,
                           keepPlugins: !!el('chan-keep-plugins')?.checked }),
  });
  _busy = false;
  await afterSwitch(r, { version: _probe.version, edition: _probe.edition });
}

async function switchToOfficial() {
  const word = el('chan-confirm-name')?.value.trim().toLowerCase() || '';
  const password = el('chan-password')?.value || '';
  if (word !== 'official') { toast(errText('confirm_mismatch'), 'error'); return; }
  if (!password) { el('chan-password')?.focus(); return; }
  _busy = true; repaint();
  const r = await apiFetchStatus(`${API_ADMIN}?action=official_switch`, {
    method: 'POST', body: JSON.stringify({ confirm: 'official', password }),
  });
  _busy = false;
  await afterSwitch(r, { version: null, edition: 'official' });
}

/** The channel is written; the reinstall either started (Python: a background run
 *  the tab follows), completed in the same request (PHP: reload), or could not start
 *  (the switch stays pending, with Reinstall / Cancel on the card). */
async function afterSwitch(r, target) {
  if (!(r.ok && r.data?.ok)) {
    toast(errText(r.data?.error), 'error');
    repaint();
    return;
  }
  _state = r.data.channel || _state;
  _view = 'summary'; _probe = null; clearDraft();
  const upd = r.data.update || {};
  if (upd.applied) {
    toast(t('admin.channelSwitched', 'Update source changed: reinstalled (v{v}) — reloading…', { v: upd.applied }).replace('{v}', upd.applied), 'success');
    setTimeout(() => location.reload(), 2000);
    return;
  }
  if (r.data.updateStarted && typeof _hooks.onUpdateStarted === 'function') {
    _hooks.onUpdateStarted({ version: upd.target || target.version, edition: target.edition });
    return;
  }
  toast(t('admin.channelSwitchNoUpdate', 'Update source changed, but the reinstall did not start: {why}', { why: errText(upd.error) }).replace('{why}', errText(upd.error)), 'warning');
  if (typeof _hooks.onChanged === 'function') _hooks.onChanged();
  repaint();
}

async function cancelSwitch() {
  _busy = true; repaint();
  const r = await apiFetchStatus(`${API_ADMIN}?action=channel_cancel`, { method: 'POST', body: '{}' });
  _busy = false;
  if (r.ok && r.data?.ok) {
    _state = r.data.channel;
    toast(t('admin.channelCancelled', 'Switch cancelled.'), 'success');
    if (typeof _hooks.onChanged === 'function') _hooks.onChanged();
  } else {
    toast(errText(r.data?.error), 'error');
  }
  repaint();
}

/** Delegated clicks: the card is re-rendered with the whole tab, so listeners live on
 *  the tab root (bound once per render by the tab). */
export function bindChannelCard(root, hooks = {}) {
  _hooks = { ..._hooks, ...hooks };
  const card = root.querySelector('#channel-card');
  if (!card) return;
  card.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-chan]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.chan;
    if (act === 'fork-input' || act === 'summary' || act === 'official-confirm') { clearDraft(); _view = act; repaint(); if (act === 'fork-input') el('chan-fork-url')?.focus(); return; }
    if (act === 'probe') { probe(); return; }
    if (act === 'switch') { switchToFork(); return; }
    if (act === 'official-switch') { switchToOfficial(); return; }
    if (act === 'cancel') { cancelSwitch(); return; }
    if (act === 'reinstall' && typeof _hooks.onReinstall === 'function') _hooks.onReinstall();
  });
  const keep = (ev) => {
    const tg = ev.target;
    if (tg?.id === 'chan-fork-url') _draft.url = tg.value;
    else if (tg?.id === 'chan-confirm-name') _draft.name = tg.value;
    else if (tg?.id === 'chan-password') _draft.password = tg.value;
    else if (tg?.id === 'chan-keep-plugins') _draft.keep = !!tg.checked;
  };
  card.addEventListener('input', keep);
  card.addEventListener('change', keep);
  card.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target?.id === 'chan-fork-url') { ev.preventDefault(); probe(); }
  });
}

export async function loadChannel() {
  const s = await apiFetch(`${API_ADMIN}?action=update_channel`);
  if (s && s.channel) _state = s;
  repaint();
  return _state;
}

export function channelState() { return _state; }
