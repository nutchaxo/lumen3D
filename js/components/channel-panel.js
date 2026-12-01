/* ============================================================
   IRIBHM Microscopy Platform - Channel Controls
   ============================================================ */

window.createChannelPanel = function() {
  function _getEl(id) { return _container ? _container.querySelector('#' + id) : null; }
  let _container = null;
  let _channels = [];
  let _histograms = [];
  let _onChangeCallback = null;
  let _langUnsub = null;
  // The dataset metadata init() was given — the source the channel defaults are
  // re-derived from when the workspace is reset.
  let _metadata = null;

  // Extra sidebar entries that are NOT image channels — the tracking point cloud
  // today, a surface mesh tomorrow. Kept in their own list so `_channels` stays
  // strictly 1:1 with the real channels: getState/setState, the shader uniform
  // writes in VolumeViewer.updateChannel and the workspace serialisation all index
  // by channel number, and slipping a pseudo-channel into that array would shift
  // every one of them. A layer never reaches _notify() — it has no uniforms.
  //
  // Layer contract: { id, title, swatch?, summary?, body(): html, bind(root),
  //                   onVisibility(bool), visible, expanded }
  // The panel owns the shell (visibility checkbox, disclosure); the layer owns its
  // body and binds its own controls. No histogram is rendered here — the plugin
  // loop that injects one runs only on the channel path, so the absence is
  // structural rather than a filter someone can forget.
  let _layers = [];

  // Solo is a toggle. Pressing it isolates a channel; pressing the SAME channel's
  // button again restores the visibility that was in place just before — so a
  // channel the operator had deliberately switched off (a noisy one) does not come
  // back on. If nothing at all was visible then, everything is re-enabled instead
  // of restoring an all-black screen. Any manual visibility edit while solo is on
  // makes the snapshot stale, so it clears the solo (next press re-isolates).
  let _soloIdx = null;      // channel currently isolated, null when solo is off
  let _soloRestore = null;  // enabled flags captured when solo was engaged

  const DEFAULT_COLORS = ['#00FF00', '#00AAFF', '#FF00FF', '#FF0000'];

  // A channel colour is dataset / workspace / shared-link data that ends up in inline
  // styles and in a shader uniform. Only a hex colour is accepted (3 digits are expanded);
  // anything else, including a string carrying CSS declarations, is replaced by `fallback`.
  function _safeColor(value, fallback) {
    if (typeof value === 'string') {
      const c = value.trim();
      if (/^#[0-9a-f]{6}$/i.test(c)) return c;
      if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    }
    return fallback;
  }
  const OPACITY_LEVELS = [0.7, 0.42, 1];

  function init(containerId, metadata, onChange) {
    _container = document.getElementById(containerId);
    if (!_container) return;
    _bindHoverEffects(_container);
    _onChangeCallback = onChange;
    _metadata = metadata || null;

    _buildChannels(metadata);
    _renderAll();
    _channels.forEach((_, idx) => _notify(idx));
    // Static labels follow the document pass on a language switch; the ones
    // composed in code (slider readouts, summary) are re-synced here.
    if (!_langUnsub && typeof I18n !== 'undefined' && I18n.onLanguageChange) {
      _langUnsub = I18n.onLanguageChange(() => {
        if (!_container) return;
        I18n.translateDOM(_container);
        _channels.forEach((_, idx) => _syncChannelUi(idx));
        _applySoloUi();
      });
    }
  }

  /**
   * Every channel back to the dataset's own display defaults (Reset workspace).
   * Rebuilds from the metadata `init` was handed rather than from a captured
   * snapshot, so what the operator gets is exactly what a fresh open gives.
   * Registered layers (the tracking point cloud) survive: they are not channels.
   */
  function reset() {
    if (!_container || !_metadata) return;
    _buildChannels(_metadata);
    _renderAll();
    _channels.forEach((_, idx) => _notify(idx));
  }

  const _WINDOW_DEFAULTS = { min: 0, max: 1, gamma: 1, opacity: 0.7, denoise_sigma: 0 };

  // One channel's display window from untrusted values (metadata, workspace, a sibling's
  // relayed edit): a missing or non-numeric field falls back to `fallback`, the rest is
  // clamped. Gamma and midtone are derived from each other; the midtone given wins.
  function _sanitizeWindow(src, fallback) {
    const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
    const pick = (v, d) => { const n = num(v); return Number.isFinite(n) ? n : d; };
    const min = Math.min(_clamp01(pick(src.min, fallback.min)), 0.99);
    const max = _clamp01(Math.max(_clamp01(pick(src.max, fallback.max)), min + 0.01));
    const rawGamma = num(src.gamma);
    const rawMid = num(src.midtone);
    let gamma = Number.isFinite(rawGamma) ? _clamp(rawGamma, 0.18, 5.5) : (Number.isFinite(fallback.gamma) ? fallback.gamma : 1);
    let midtone;
    if (Number.isFinite(rawMid)) {
      midtone = _clamp01(rawMid);
      gamma = _midtoneToGamma((midtone - min) / Math.max(0.001, max - min));
    } else if (Number.isFinite(rawGamma) || !Number.isFinite(fallback.midtone)) {
      midtone = min + Math.pow(0.5, 1.0 / gamma) * (max - min);
    } else {
      midtone = fallback.midtone;
    }
    midtone = _clamp(midtone, min + 0.01, max - 0.01);
    return {
      min, max, gamma, midtone,
      opacity: _clamp(pick(src.opacity, Number.isFinite(fallback.opacity) ? fallback.opacity : 0.7), 0.05, 1),
      denoise_sigma: _clamp(pick(src.denoise_sigma, Number(fallback.denoise_sigma) || 0), 0, 5)
    };
  }

  function _buildChannels(metadata) {
    const numChannels = Math.max(1, Number(metadata?.dimensions?.c) || 1);
    const metaChannels = Array.isArray(metadata?.channels) ? metadata.channels : [];
    const metaColors = Array.isArray(metadata?.colors) ? metadata.colors : [];
    const displayDefaults = Array.isArray(metadata?.display_defaults) ? metadata.display_defaults : [];
    const prepApplied = Boolean(metadata?.preprocessing_applied);
    _channels = [];
    _soloIdx = null;
    _soloRestore = null;
    // BUG-070: no clear here — _renderAll() below replaces the container's innerHTML
    // wholesale, so this write was immediately overwritten (dead DOM churn).

    for (let i = 0; i < numChannels; i++) {
      const channelMeta = metaChannels[i];
      const dd = displayDefaults[i] || null;

      // Nom : display_defaults > channelMeta > fallback générique
      const name = dd?.name
        || (typeof channelMeta === 'string' ? channelMeta : (channelMeta?.name || `Channel ${i + 1}`));

      // Couleur : display_defaults > metadata.colors[i] > channelMeta.color > auto-détection
      const color = _safeColor(dd?.color, null)
        || _safeColor(metaColors[i], null)
        || _safeColor(typeof channelMeta === 'object' ? channelMeta?.color : null, null)
        || _safeColor(_colorForChannel(name, i), DEFAULT_COLORS[i % DEFAULT_COLORS.length]);

      // Quand display_defaults est présent, on utilise ses valeurs de contraste/gamma.
      // Sinon, si preprocessing_applied: identité (min=0, max=1, gamma=1).
      // Sinon, fallback sur channelMeta (rétrocompatibilité).
      // Metadata is operator-editable: every value goes through the same clamps as a
      // workspace restore. The midtone follows from the gamma (0.5^(1/gamma)) unless given.
      let win;
      if (dd) {
        win = _sanitizeWindow({ min: dd.min, max: dd.max, gamma: dd.gamma, opacity: dd.opacity ?? channelMeta?.opacity, denoise_sigma: dd.denoise_sigma }, _WINDOW_DEFAULTS);
      } else if (prepApplied) {
        win = _sanitizeWindow({ midtone: 0.5, opacity: channelMeta?.opacity }, _WINDOW_DEFAULTS);
      } else {
        win = _sanitizeWindow({
          min: channelMeta?.min, max: channelMeta?.max, gamma: channelMeta?.gamma,
          midtone: channelMeta?.midtone ?? channelMeta?.mid, opacity: channelMeta?.opacity
        }, _WINDOW_DEFAULTS);
      }

      _channels.push({
        idx: i,
        name,
        color,
        min: win.min,
        max: win.max,
        midtone: win.midtone,
        gamma: win.gamma,
        opacity: win.opacity,
        enabled: dd ? (dd.enabled !== false) : ((channelMeta?.enabled !== undefined ? channelMeta.enabled : channelMeta?.active) !== false),
        expanded: channelMeta?.expanded !== undefined ? channelMeta.expanded : (i === 0),
        filterBackground: channelMeta?.filterBackground || false,
        denoise_sigma: win.denoise_sigma
      });
    }
  }

  function setHistograms(histograms = []) {
    _histograms = histograms;
    if (typeof PluginRegistry !== 'undefined') {
      const plugins = PluginRegistry.listByPlacement('channels');
      _channels.forEach((_, idx) => {
        const item = _getEl(`channel-item-${idx}`);
        plugins.forEach(p => {
          const mod = PluginRegistry.getModule(p.id);
          if (mod?.impl?.syncUI) {
            try { mod.impl.syncUI(idx, _channels[idx], item, () => _histograms); }
            catch (err) { console.warn(`[ChannelPanel] syncUI failed for "${p.id}":`, err); }
          }
        });
      });
    }
  }

  function getState() {
    return _channels.map(channel => ({ ...channel, denoise_sigma: Number(channel.denoise_sigma) || 0 }));
  }

  // The next state of channel `idx` given a (partial) item: every value clamped, the
  // midtone and gamma re-derived from each other. Shared by setState and patchChannel so
  // a workspace restore and a sibling's relayed edit clamp the same way.
  function _normalizeChannel(idx, item) {
    const cur = _channels[idx];
    // BUG-044: min is capped at 0.99 and max re-clamped into [0,1] above min (see _sanitizeWindow).
    const win = _sanitizeWindow({
      min: item.min, max: item.max, gamma: item.gamma, midtone: item.midtone ?? item.mid,
      opacity: item.opacity, denoise_sigma: item.denoise_sigma
    }, cur);

    return {
      ...cur,
      color: _safeColor(item.color, cur.color),
      min: win.min,
      max: win.max,
      midtone: win.midtone,
      gamma: win.gamma,
      opacity: win.opacity,
      enabled: (item.enabled !== undefined ? item.enabled : item.active) !== false,
      expanded: item.expanded === undefined ? cur.expanded : Boolean(item.expanded),
      denoise_sigma: win.denoise_sigma
    };
  }

  // A channel name is what Compare pairs channels by across panels, so a saved rename
  // must come back on restore; a blank or non-string value keeps the current name.
  function _safeName(value, fallback) {
    if (typeof value !== 'string') return fallback;
    const name = value.trim().slice(0, 128);
    return name || fallback;
  }

  function setState(state = [], options = {}) {
    if (!Array.isArray(state)) return;
    state.forEach((item, idx) => {
      if (!_channels[idx] || !item || typeof item !== 'object') return;
      _channels[idx] = { ..._normalizeChannel(idx, item), name: _safeName(item.name, _channels[idx].name) };
      _clampMidtone(idx);
    });
    // Restoring a workspace rewrites every visibility flag, so the solo snapshot
    // no longer describes anything on screen.
    _soloIdx = null;
    _soloRestore = null;
    _renderAll();
    if (options.notify !== false) _channels.forEach((_, idx) => _notify(idx));
  }

  // One channel's settings, applied to the markup in place: a sibling panel's edit is
  // relayed once per frame while a handle is dragged, and rebuilding the whole panel
  // (markup, listeners, icons, translation, every histogram) for each one stalls every
  // page sharing the thread. A solo survives unless this edit changes the visibility.
  function patchChannel(idx, item, options = {}) {
    if (!_channels[idx] || !item || typeof item !== 'object') return null;
    const before = _channels[idx];
    _channels[idx] = _normalizeChannel(idx, item);
    _clampMidtone(idx);
    const channel = _channels[idx];
    const row = _getEl(`channel-item-${idx}`);
    if (channel.enabled !== before.enabled) {
      const toggle = _getEl(`ch-toggle-${idx}`);
      if (toggle) toggle.checked = channel.enabled;
      _clearSolo();
    }
    if (channel.expanded !== before.expanded && row) {
      row.classList.toggle('expanded', channel.expanded);
      const button = row.querySelector('[data-channel-action="expand"]');
      if (button) {
        button.setAttribute('aria-expanded', String(channel.expanded));
        const icon = button.querySelector('[data-lucide]');
        if (icon) icon.setAttribute('data-lucide', channel.expanded ? 'chevron-up' : 'chevron-down');
        if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons([button]);
      }
    }
    _syncChannelUi(idx);
    if (options.notify !== false) _notify(idx);
    return { ...channel };
  }

  function _renderAll() {
    if (!_container) return;
    _container.innerHTML = _channels.map(channel => _channelHtml(channel)).join('')
      + _layers.map(layer => _layerHtml(layer)).join('');
    _channels.forEach(channel => _bindChannel(channel.idx));
    _layers.forEach(layer => _bindLayer(layer));
    if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons([_container]);
    // The markup carries data-i18n keys with English fallback text; the page's
    // translation pass ran before this panel existed, so translate it here.
    if (typeof I18n !== 'undefined' && I18n.translateDOM) I18n.translateDOM(_container);
    _channels.forEach((_, idx) => {
      _syncChannelUi(idx);
    });
    // A re-render (a layer registering, say) rebuilds the buttons from scratch —
    // re-stamp the pressed state so an active solo keeps showing as active.
    _applySoloUi();
  }

  function _clearSolo() {
    if (_soloIdx === null && _soloRestore === null) return;
    _soloIdx = null;
    _soloRestore = null;
    _applySoloUi();
  }

  function _applySoloUi() {
    if (!_container) return;
    _container.querySelectorAll('[data-channel-action="solo"]').forEach(button => {
      const on = _soloIdx !== null && Number(button.dataset.channelIdx) === _soloIdx;
      const key = on ? 'js.showAllChannels' : 'js.soloChannel';
      const translated = typeof I18n !== 'undefined' ? I18n.t(key) : key;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
      // Swap the i18n key too, not just the rendered title: a language switch
      // re-reads data-i18n-title, so leaving it stale would flip the label back.
      button.setAttribute('data-i18n-title', key);
      button.setAttribute('title', translated === key ? (on ? 'Show all channels' : 'Solo channel') : translated);
    });
  }

  function _esc(s) { return Utils.escapeHtml ? Utils.escapeHtml(String(s ?? '')) : String(s ?? ''); }

  function _layerHtml(layer) {
    // A deliberately clean shell rather than a copy of _channelHtml's: that one
    // opens .channel-header-row and never closes it, so .channel-summary and
    // .channel-advanced end up siblings of the grid instead of children of the
    // item. Reusing it would import the bug.
    return `
      <section class="channel-item is-layer${layer.expanded ? ' expanded' : ''}" id="layer-item-${_esc(layer.id)}">
        <div class="layer-head">
          <label class="layer-toggle" title="${_esc(layer.title)}">
            <input type="checkbox" id="layer-toggle-${_esc(layer.id)}" ${layer.visible ? 'checked' : ''}>
            <span class="channel-swatch" style="background:${_esc(layer.swatch || '#8ab4f8')};margin-left:8px;"></span>
          </label>
          <span class="layer-title">${_esc(layer.title)}</span>
          <button class="btn btn-ghost btn-sm channel-icon-btn channel-disclosure" type="button"
                  data-layer-action="expand" data-layer-id="${_esc(layer.id)}" aria-expanded="${Boolean(layer.expanded)}">
            <i data-lucide="${layer.expanded ? 'chevron-up' : 'chevron-down'}"></i>
          </button>
        </div>
        <div class="layer-summary" id="layer-summary-${_esc(layer.id)}">${_esc(layer.summary || '')}</div>
        <div class="layer-body" id="layer-body-${_esc(layer.id)}">${typeof layer.body === 'function' ? layer.body() : ''}</div>
      </section>`;
  }

  function _bindLayer(layer) {
    const root = _getEl(`layer-item-${layer.id}`);
    if (!root) return;
    const toggle = _getEl(`layer-toggle-${layer.id}`);
    if (toggle) {
      toggle.addEventListener('change', () => {
        layer.visible = toggle.checked;
        layer.onVisibility?.(layer.visible);
      });
    }
    const disclosure = root.querySelector('[data-layer-action="expand"]');
    if (disclosure) {
      disclosure.addEventListener('click', () => {
        layer.expanded = !layer.expanded;
        root.classList.toggle('expanded', layer.expanded);
        disclosure.setAttribute('aria-expanded', String(layer.expanded));
        const icon = disclosure.querySelector('i');
        if (icon) {
          icon.setAttribute('data-lucide', layer.expanded ? 'chevron-up' : 'chevron-down');
          if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons([disclosure]);
        }
      });
    }
    layer.bind?.(root);
  }

  /** Register a non-channel entry. Returns a handle to update its status line. */
  function registerLayer(def) {
    if (!def || !def.id) return null;
    const layer = Object.assign({ visible: true, expanded: false, summary: '' }, def);
    _layers = _layers.filter(l => l.id !== layer.id).concat(layer);
    _renderAll();
    return {
      setSummary(text) {
        layer.summary = text;
        const el = _getEl(`layer-summary-${layer.id}`);
        if (el) el.textContent = text;
      },
      // Re-render the body only (a full _renderAll would tear down an open colour
      // popup or an in-progress slider drag on the channels above).
      refreshBody() {
        const el = _getEl(`layer-body-${layer.id}`);
        if (!el || typeof layer.body !== 'function') return;
        el.innerHTML = layer.body();
        if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons([el]);
        layer.bind?.(_getEl(`layer-item-${layer.id}`));
      },
      remove() { _layers = _layers.filter(l => l.id !== layer.id); _renderAll(); }
    };
  }

  const PALETTE = [
    // Flashy / Neon (Row 1)
    ['#FF0000', '#00FF00', '#FF8800', '#FFFF00', '#8800FF', '#FF00FF', '#00AAFF', '#00FFFF', '#FFFFFF'],
    // Lighter (Row 2)
    ['#FF8888', '#88FF88', '#FFCC88', '#FFFF88', '#CC88FF', '#FF88FF', '#88CCFF', '#88FFFF', '#CCCCCC'],
    // Darker (Row 3)
    ['#AA0000', '#00AA00', '#AA5500', '#AAAA00', '#5500AA', '#AA00AA', '#0055AA', '#00AAAA', '#666666']
  ];

  function _colorGridHtml(idx) {
    let html = `<div class="color-grid-popup" id="ch-color-popup-${idx}" style="display: none; position: absolute; right: 0; top: 100%; margin-top: 4px; background: var(--bg-surface, #222); border: 1px solid var(--border-default, #444); border-radius: 6px; padding: 6px; z-index: 100; box-shadow: 0 4px 12px rgba(0,0,0,0.5); flex-direction: column; gap: 4px;">`;
    for (const row of PALETTE) {
      html += `<div style="display: flex; gap: 4px;">`;
      for (const color of row) {
        html += `<button type="button" data-channel-action="set-color" data-channel-idx="${idx}" data-color="${color}" style="width: 20px; height: 20px; border-radius: 4px; border: 1px solid rgba(255,255,255,0.15); background: ${color}; padding: 0; cursor: pointer; transition: transform 0.1s;" title="${color}"></button>`;
      }
      html += `</div>`;
    }
    html += `</div>`;
    return html;
  }

  function _channelHtml(channel) {
    const safeName = Utils.escapeHtml ? Utils.escapeHtml(channel.name) : channel.name;
    // SEC-019: channel.color is dataset/user data injected into inline styles —
    // escape before interpolation to prevent CSS/attribute injection.
    const safeColor = _safeColor(channel.color, '#ffffff');
    const expanded = channel.expanded ? 'expanded' : '';
    
    let pluginsHtml = '';
    if (typeof PluginRegistry !== 'undefined') {
      PluginRegistry.listByPlacement('channels').forEach(p => {
        const mod = PluginRegistry.getModule(p.id);
        // A throwing channel plugin must degrade to "no extra UI", never abort the
        // panel render (which would reject viewer boot). Mirrors PluginRegistry's
        // per-plugin isolation for the channel-panel host extension points.
        if (mod?.impl?.getChannelUI) {
          try { pluginsHtml += mod.impl.getChannelUI(channel); }
          catch (err) { console.warn(`[ChannelPanel] getChannelUI failed for "${p.id}":`, err); }
        }
      });
    }

    return `
      <section class="channel-item ${expanded}" id="channel-item-${channel.idx}">
          <div class="channel-header-row">
            <div class="channel-main">
              <div class="channel-name" style="cursor:default">
                <label style="display:flex;align-items:center;margin:0;cursor:pointer;">
                  <input type="checkbox" id="ch-toggle-${channel.idx}" ${channel.enabled ? 'checked' : ''}>
                  <span class="channel-swatch" style="background:${safeColor};margin-left:8px;"></span>
                </label>
                <input type="text" id="ch-name-input-${channel.idx}" value="${safeName}" spellcheck="false" style="background:transparent;border:none;border-bottom:1px solid transparent;color:inherit;font-size:inherit;font-family:inherit;font-weight:inherit;outline:none;width:100%;transition:border-color 0.2s;">
              </div>
              <div class="channel-quick">
              <button class="btn btn-ghost btn-sm channel-icon-btn" type="button" data-channel-action="solo" data-channel-idx="${channel.idx}" aria-pressed="false" title="Solo channel" data-i18n-title="js.soloChannel">
                <i data-lucide="focus"></i>
              </button>
              <button class="btn btn-ghost btn-sm channel-icon-btn" type="button" data-channel-action="opacity" data-channel-idx="${channel.idx}" title="Cycle opacity" data-i18n-title="js.cycleOpacity">
                <i data-lucide="droplets"></i>
              </button>
              <div style="position: relative; display: inline-block;">
                <button class="btn btn-ghost btn-sm channel-icon-btn" type="button" data-channel-action="toggle-color" data-channel-idx="${channel.idx}" title="Channel color" data-i18n-title="js.channelColor">
                  <span class="channel-swatch" style="background:${safeColor}; width:16px; height:16px; display:inline-block; border-radius:3px; border:1px solid rgba(255,255,255,0.2); vertical-align:middle;"></span>
                </button>
                ${_colorGridHtml(channel.idx)}
              </div>
              <button class="btn btn-ghost btn-sm channel-icon-btn channel-disclosure" type="button" data-channel-action="expand" data-channel-idx="${channel.idx}" aria-expanded="${channel.expanded}">
                <i data-lucide="${channel.expanded ? 'chevron-up' : 'chevron-down'}"></i>
              </button>
            </div>
          </div>
          <div class="channel-summary">
            <span id="ch-summary-${channel.idx}">0-100 | gamma 1.00</span>
          </div>
          <div class="channel-advanced" id="ch-advanced-${channel.idx}">
            ${pluginsHtml}
          </div>
      </section>
    `;
  }

  function _bindChannel(idx) {
    const item = _getEl(`channel-item-${idx}`);
    if (!item) return;
      item.querySelector(`#ch-toggle-${idx}`)?.addEventListener('change', (e) => {
        _channels[idx].enabled = e.target.checked;
        item.classList.toggle('is-disabled', !_channels[idx].enabled);
        _clearSolo();
        _notify(idx);
      });
      const nameInput = item.querySelector(`#ch-name-input-${idx}`);
      if (nameInput) {
        nameInput.addEventListener('change', (e) => {
          const name = _safeName(e.target.value, _channels[idx].name);
          if (e.target.value !== name) e.target.value = name;
          _channels[idx].name = name;
          _notify(idx);
        });
      }

    item.addEventListener('click', (e) => {
      const button = e.target.closest('[data-channel-action]');
      if (!button) return;
      const action = button.dataset.channelAction;
      if (action === 'expand') {
        _channels[idx].expanded = !_channels[idx].expanded;
        item.classList.toggle('expanded', _channels[idx].expanded);
        button.setAttribute('aria-expanded', String(_channels[idx].expanded));
        const icon = button.querySelector('[data-lucide]');
        if (icon) icon.setAttribute('data-lucide', _channels[idx].expanded ? 'chevron-up' : 'chevron-down');
        if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons([button]);
        _notify(idx);
        return;
      }
      if (action === 'toggle-color') {
        const popup = _getEl(`ch-color-popup-${idx}`);
        if (popup) {
          const isVisible = popup.style.display === 'flex';
          document.querySelectorAll('.color-grid-popup').forEach(p => p.style.display = 'none');
          if (!isVisible) popup.style.display = 'flex';
        }
        return;
      }
      if (action === 'set-color') {
        _channels[idx].color = _safeColor(button.dataset.color, _channels[idx].color);
        const popup = _getEl(`ch-color-popup-${idx}`);
        if (popup) popup.style.display = 'none';
        _syncChannelUi(idx);
        _notify(idx);
        return;
      }
      if (action === 'solo') {
        const unsolo = _soloIdx === idx;
        const restore = unsolo
          && Array.isArray(_soloRestore)
          && _soloRestore.length === _channels.length
          && _soloRestore.some(Boolean)
          ? _soloRestore : null;
        // Only the FIRST solo snapshots: soloing straight from another solo must not
        // record that isolated state, or leaving solo would strand the operator on a
        // single channel instead of the view they started from.
        if (_soloIdx === null) _soloRestore = _channels.map(channel => channel.enabled);
        _channels.forEach((channel, channelIdx) => {
          channel.enabled = unsolo ? (restore ? restore[channelIdx] : true) : channelIdx === idx;
          const toggle = _getEl(`ch-toggle-${channelIdx}`);
          if (toggle) toggle.checked = channel.enabled;
          _getEl(`channel-item-${channelIdx}`)?.classList.toggle('is-disabled', !channel.enabled);
          _notify(channelIdx);
        });
        _soloIdx = unsolo ? null : idx;
        if (unsolo) _soloRestore = null;
        _applySoloUi();
        return;
      }
      if (action === 'opacity') {
        const current = OPACITY_LEVELS.findIndex(level => Math.abs(level - _channels[idx].opacity) < 1e-6);
        _channels[idx].opacity = OPACITY_LEVELS[(current + 1 + OPACITY_LEVELS.length) % OPACITY_LEVELS.length];
        _syncChannelUi(idx);
        _notify(idx);
        return;
      }
    });

    if (typeof PluginRegistry !== 'undefined') {
      PluginRegistry.listByPlacement('channels').forEach(p => {
        const mod = PluginRegistry.getModule(p.id);
        if (mod?.impl?.bindChannelUI) {
          try {
            mod.impl.bindChannelUI(idx, _channels[idx], item, {
              getState: (i) => _channels[i],
              onStateChange: (i, state) => {
                _channels[i] = { ..._channels[i], ...state };
                _clampMidtone(i);
                _syncChannelUi(i);
                _notify(i);
              },
              getHistograms: () => _histograms
            });
          } catch (err) { console.warn(`[ChannelPanel] bindChannelUI failed for "${p.id}":`, err); }
        }
      });
    }
  }

  // Histogram code moved to histogram plugin

  function _syncChannelUi(idx) {
    const channel = _channels[idx];
    channel.gamma = _midtoneToGamma(_relativeMidtone(idx));
    const item = _getEl(`channel-item-${idx}`);
    if (item) item.classList.toggle('is-disabled', !channel.enabled);
    const swatches = item?.querySelectorAll('.channel-swatch');
    if (swatches) swatches.forEach(sw => sw.style.background = channel.color);
    const summary = _getEl(`ch-summary-${idx}`);
    const minVal = Math.round(channel.min * 255);
    const maxVal = Math.round(channel.max * 255);
    if (summary) summary.textContent = `${minVal}-${maxVal} | gamma ${channel.gamma.toFixed(2)} | ${Math.round(channel.opacity * 100)}%`;
    
    if (typeof PluginRegistry !== 'undefined' && item) {
      PluginRegistry.listByPlacement('channels').forEach(p => {
        const mod = PluginRegistry.getModule(p.id);
        if (mod?.impl?.syncUI) {
          try { mod.impl.syncUI(idx, channel, item, () => _histograms); }
          catch (err) { console.warn(`[ChannelPanel] syncUI failed for "${p.id}":`, err); }
        }
      });
    }
  }

  function _clampMidtone(idx) {
    const channel = _channels[idx];
    channel.midtone = _clamp(channel.midtone, channel.min + 0.01, channel.max - 0.01);
  }

  function _relativeMidtone(idx) {
    const channel = _channels[idx];
    return _clamp01((channel.midtone - channel.min) / Math.max(0.001, channel.max - channel.min));
  }

  function _midtoneToGamma(value) {
    const v = _clamp(value, 0.001, 0.999);
    return Math.max(0.18, Math.min(5.5, Math.log(0.5) / Math.log(v)));
  }

  function _notify(idx) {
    if (_onChangeCallback) _onChangeCallback(idx, { ..._channels[idx] });
  }

  // _autoRangeFromHistogram removed

  function _colorForChannel(name, idx) {
    const lower = String(name || '').toLowerCase();
    // White-label: channel-name → colour presets come from the instance config
    // (channelColorPresets: [{match, color}]) rather than a hardcoded fluorophore
    // map, so the engine presumes no imaging domain. Falls back to the neutral
    // DEFAULT_COLORS cycle when nothing matches (or no presets are configured).
    try {
      if (typeof InstanceConfig !== 'undefined' && InstanceConfig.get) {
        const presets = InstanceConfig.get('channelColorPresets');
        if (Array.isArray(presets)) {
          for (const p of presets) {
            if (p && typeof p.match === 'string' && p.color &&
                lower.includes(p.match.toLowerCase())) return p.color;
          }
        }
      }
    } catch (_) { /* fall through to the neutral default cycle */ }
    return DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
  }

  function _clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function _clamp01(value) {
    const num = Number(value);
    return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0;
  }

  // Close color popups when clicking outside.
  // LEAK-016 (Rule 1.2): keep a handle so the document-level listener can be torn
  // down (it was registered once at construction and never removed).
  // Hover / focus feedback. These were inline onmouseover / onfocus attributes, which the
  // enforced CSP drops; one delegated listener pair per container does the same through the CSSOM.
  function _bindHoverEffects(container) {
    if (container.__lumenHoverBound) return;
    container.__lumenHoverBound = true;
    const swatch = e => e.target.closest ? e.target.closest('.color-grid-popup button') : null;
    const nameField = e => (e.target && e.target.id && e.target.id.indexOf('ch-name-input-') === 0) ? e.target : null;
    container.addEventListener('mouseover', e => { const b = swatch(e); if (b) b.style.transform = 'scale(1.1)'; });
    container.addEventListener('mouseout', e => { const b = swatch(e); if (b) b.style.transform = 'scale(1)'; });
    container.addEventListener('focusin', e => { const f = nameField(e); if (f) f.style.borderColor = 'rgba(255,255,255,0.2)'; });
    container.addEventListener('focusout', e => { const f = nameField(e); if (f) f.style.borderColor = 'transparent'; });
  }

  const _onDocClick = (e) => {
    if (!e.target.closest('[data-channel-action="toggle-color"]') && !e.target.closest('.color-grid-popup')) {
      document.querySelectorAll('.color-grid-popup').forEach(p => p.style.display = 'none');
    }
  };
  document.addEventListener('click', _onDocClick);

  function dispose() {
    document.removeEventListener('click', _onDocClick);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', dispose);
    // A page restored from the back/forward cache keeps its DOM but pagehide removed the
    // listener: put it back (addEventListener ignores a duplicate registration).
    window.addEventListener('pageshow', e => { if (e.persisted) document.addEventListener('click', _onDocClick); });
  }

  return {
    init,
    reset,
    setHistograms,
    getState,
    setState,
    patchChannel,
    registerLayer,
    dispose
  };
};
const ChannelPanel = window.createChannelPanel();
