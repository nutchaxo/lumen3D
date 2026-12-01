/* ============================================================
   IRIBHM Microscopy Platform — Decomposition Panel
   ============================================================ */

const DecompositionPanel = (() => {
  let _isOpen = false;
  let _customViews = []; // { id: string, name: string, state: array of channel states }
  let _baseViews = {}; // idx -> { state: array of channel states, edited: boolean }
  let _canvases = []; // { canvas, ctx, state: array of channel states }
  
  let _editingCustomId = null;
  let _savedGlobalState = null;

  // The list is rebuilt from scratch on every change, which would drop keyboard focus on
  // the floor. Each build records its focusable controls ({ key, role, el }); the next
  // build focuses the matching control again, or the one an action asked for.
  let _focusables = [];
  let _focusIntent = null; // { key, role } requested by the action that triggers a rebuild
  let _exportLayout = 'main-right';

  // ELE-27 (PERF-001) / ELE-31: vignette rendering is decoupled from the hot post-render
  // loop. The post-render fires on every dirty frame (camera/cube motion); rendering N+1
  // ray-marches per frame would collapse the FPS. A pure debounce fixed the FPS but made
  // the vignettes feel dead — each moving frame re-armed the timer, so during a continuous
  // drag nothing redrew for 1–2 s (only once you stopped). We now THROTTLE instead:
  //   • while moving → a reduced-resolution "draft" vignette render at most every
  //     _DECOMP_THROTTLE_MS, so the previews track the embryo live (≈15 fps);
  //   • _DECOMP_QUIET_MS after the last dirty frame → one full-resolution render
  //     (trailing edge) so the settled image is pixel-exact.
  // Draft renders shrink the WebGL buffer by _DECOMP_DRAFT_SCALE and let drawImage upscale
  // into the full-res 2D canvas: live-but-soft while dragging, sharp the instant you stop.
  let _decompDirty = false;
  let _decompRenderTimer = null;
  let _lastDecompRenderTs = 0;
  const _DECOMP_QUIET_MS = 140;
  const _DECOMP_THROTTLE_MS = 66;   // ≈15 live updates/s during motion
  const _DECOMP_DRAFT_SCALE = 0.5;  // draft buffer = half-res (≈4× cheaper), then upscaled

  // LEAK-015 (Rule 1.2): unsubscribe returned by VolumeViewer.setOnPostRender, kept
  // so the permanent post-render hook (and the _canvases it captures in closure) can
  // be released on page teardown instead of living until unload.
  let _offPostRender = null;

  function _scheduleDecompRender() {
    if (!_isOpen) return;
    _decompDirty = true;
    // Trailing edge: always (re)arm a full-quality render for when motion settles.
    if (_decompRenderTimer !== null) clearTimeout(_decompRenderTimer);
    _decompRenderTimer = setTimeout(() => {
      _decompRenderTimer = null;
      if (_isOpen && _decompDirty) _renderDecompositions({ draft: false });
    }, _DECOMP_QUIET_MS);
    // Throttled leading edge: render a live draft now if enough time has elapsed since the
    // last one, so the vignettes follow the embryo in real time instead of only at rest.
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - _lastDecompRenderTs >= _DECOMP_THROTTLE_MS) {
      _renderDecompositions({ draft: true });
    }
  }

  function _flushDecompRender() {
    if (_decompRenderTimer !== null) { clearTimeout(_decompRenderTimer); _decompRenderTimer = null; }
    if (_isOpen) { _decompDirty = true; _renderDecompositions(); }
  }

  function _deepCopy(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // I18n key with an English fallback (a missing key makes t() return the key itself).
  function _tr(key, fallback, params) {
    let v = (typeof I18n !== 'undefined' && I18n.t) ? I18n.t(key, params) : key;
    if (v === key || v == null) {
      v = fallback;
      if (params) Object.keys(params).forEach(k => { v = v.split('{' + k + '}').join(String(params[k])); });
    }
    return v;
  }

  // Only a hex colour may reach an inline style or a canvas fillStyle.
  function _safeColor(c, fallback) {
    return (typeof c === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim())) ? c.trim() : fallback;
  }

  // Keep the (dynamically generated) toolbar button's visual state in sync,
  // whether the panel is toggled from the toolbar, the in-panel close, or restore.
  function _syncToolbarButton(on) {
    const b = document.getElementById('btn-toggle-decomposition');
    if (!b) return;
    b.classList.toggle('btn-solid', on);
    b.classList.toggle('btn-ghost', !on);
    b.classList.toggle('active', on);
  }

  // Red frame over the 3D view: the area the figure's main picture captures. Layouts
  // with a main picture (main-right, horizontal) capture the whole canvas at its own aspect.
  let _captureFrame = null;
  function _syncCaptureFrame() {
    const show = _isOpen && _exportLayout !== 'grid';
    const canvas = typeof VolumeViewer !== 'undefined' && VolumeViewer.getRenderer
      ? VolumeViewer.getRenderer()?.domElement : null;
    const host = canvas && canvas.closest ? canvas.closest('.viewer-canvas-container') : null;
    if (!show || !host) {
      if (_captureFrame) _captureFrame.hidden = true;
      return;
    }
    if (!_captureFrame) {
      _captureFrame = document.createElement('div');
      _captureFrame.setAttribute('aria-hidden', 'true');
      _captureFrame.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5;' +
        'box-sizing:border-box;border:2px solid #ff2d2d;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.6);';
    }
    if (_captureFrame.parentElement !== host) host.appendChild(_captureFrame);
    _captureFrame.hidden = false;
  }

  function _openPanel() {
    const panel = document.getElementById('decomposition-panel');
    if (!panel) return;
    _isOpen = true;
    panel.classList.remove('hidden');
    _syncToolbarButton(true);
    _syncCaptureFrame();
    _rebuildList();
    if (typeof VolumeViewer !== 'undefined' && VolumeViewer.recompileShaderForActiveChannels) {
      VolumeViewer.recompileShaderForActiveChannels();
    }
    if (typeof VolumeViewer !== 'undefined' && VolumeViewer.triggerRender) VolumeViewer.triggerRender();
    _flushDecompRender(); // ELE-27: render vignettes immediately on open
  }

  /**
   * Public toggle — the decompose-channels tool plugin's activate() calls this.
   * Returns the new open state so the registry can reflect it on the button.
   */
  function toggle() {
    if (_isOpen) {
      _closePanel(document.getElementById('decomposition-panel'), document.getElementById('btn-toggle-decomposition'));
    } else {
      _openPanel();
    }
    return _isOpen;
  }

  function init() {
    const btnToggle = document.getElementById('btn-toggle-decomposition');
    const btnClose = document.getElementById('btn-close-decomposition');
    const btnExport = document.getElementById('btn-export-decomposition');
    const panel = document.getElementById('decomposition-panel');

    // Layout buttons
    const layoutGroup = document.getElementById('export-layout-group');
    if (layoutGroup) {
      const btns = layoutGroup.querySelectorAll('[data-layout]');
      btns.forEach(btn => {
        btn.addEventListener('click', () => {
          btns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          _exportLayout = btn.dataset.layout;
          _syncCaptureFrame();
        });
      });
    }

    // The toolbar toggle button is generated by PluginRegistry.buildToolbarButtons()
    // and wired to decompose-channels' activate() → DecompositionPanel.toggle().
    // No self-binding here, so the panel works regardless of when the button is created.

    if (btnClose) {
      btnClose.addEventListener('click', () => _closePanel(panel, btnToggle));
    }

    if (btnExport) {
      btnExport.addEventListener('click', _exportImageWithChoice);
    }

    if (typeof VolumeViewer !== 'undefined') {
      // ELE-27: do NOT render vignettes synchronously in the hot loop — mark
      // dirty + (re)arm the debounce; a single render fires when the camera stops.
      // LEAK-015: keep the unsubscribe so teardown can release the hook + closure.
      _offPostRender = VolumeViewer.setOnPostRender(() => {
        if (_isOpen) _scheduleDecompRender();
      });
    }

    // LEAK-015 (Rule 1.2): in a mono-shot page the one real teardown is pagehide.
    // Release the post-render hook and drop the captured canvases so the
    // VolumeViewer↔DecompositionPanel coupling is not held until unload.
    if (typeof window !== 'undefined') {
      // A page entering the back/forward cache is frozen, not unloaded: disposing would
      // leave the restored page with a dead panel.
      window.addEventListener('pagehide', (e) => { if (e && e.persisted) return; dispose(); });
    }

    _onChannelsUpdated = () => {
      if (!_isOpen) return;
      const globalState = _getGlobalChannels();

      if (_editingCustomId !== null) {
        if (_editingCustomId.startsWith('base_')) {
          const idx = parseInt(_editingCustomId.split('_')[1]);
          if (_baseViews[idx]) {
            _baseViews[idx].state = _deepCopy(globalState);
            _baseViews[idx].edited = true;
          }
        } else {
          const view = _customViews.find(v => v.id === _editingCustomId);
          if (view) view.state = _deepCopy(globalState);
        }
      } else {
        // Update unedited base views
        globalState.forEach((ch, idx) => {
          if (_baseViews[idx] && !_baseViews[idx].edited) {
            const singleState = _deepCopy(globalState);
            singleState.forEach((sCh, sIdx) => { sCh.enabled = (sIdx === idx); });
            _baseViews[idx].state = singleState;
          }
        });
      }
      // A slider drag emits this at pointer rate: rebuild the DOM only when something the
      // list DRAWS (which views exist, their titles, names, colours, enabled flags) changed;
      // a min/max/gamma/opacity edit just needs the vignettes to pick up the new state.
      const baseState = _editingCustomId !== null && _savedGlobalState ? _savedGlobalState : globalState;
      if (_signature(_viewDescriptors(baseState)) === _listSignature) {
        _syncCanvasStates();
      } else {
        _rebuildList();
      }
      VolumeViewer.triggerRender();
    };
    window.addEventListener('channels-updated', _onChannelsUpdated);
  }

  let _onChannelsUpdated = null;
  let _listSignature = null;

  function _closePanel(panel, btnToggle) {
    _isOpen = false;
    // ELE-27: cancel any in-flight debounced render so no vignette render (nor its
    // setSize/render restoration) fires after the panel is closed.
    if (_decompRenderTimer !== null) { clearTimeout(_decompRenderTimer); _decompRenderTimer = null; }
    _decompDirty = false;
    panel.classList.add('hidden');
    _syncToolbarButton(false);
    _syncCaptureFrame();
    if (_editingCustomId !== null) {
      _stopEditing();
    }
    if (typeof VolumeViewer !== 'undefined' && VolumeViewer.recompileShaderForActiveChannels) {
      VolumeViewer.recompileShaderForActiveChannels();
      VolumeViewer.triggerRender();
    }
  }

  // LEAK-015 (Rule 1.2): full teardown — cancel any deferred render, unsubscribe the
  // permanent post-render hook, and drop the captured canvases so neither the hook's
  // closure nor the <canvas>/2D-context array is retained after teardown.
  function dispose() {
    if (_decompRenderTimer !== null) { clearTimeout(_decompRenderTimer); _decompRenderTimer = null; }
    _decompDirty = false;
    if (_offPostRender) { _offPostRender(); _offPostRender = null; }
    if (_onChannelsUpdated) { window.removeEventListener('channels-updated', _onChannelsUpdated); _onChannelsUpdated = null; }
    _canvases = [];
    _focusables = [];
    _focusIntent = null;
    if (_captureFrame) { _captureFrame.remove(); _captureFrame = null; }
  }

  function _getGlobalChannels() {
    if (typeof ChannelPanel !== 'undefined') {
      return ChannelPanel.getState() || [];
    }
    return [];
  }

  function _stopEditing() {
    const tempSavedState = _savedGlobalState;
    _editingCustomId = null;
    _savedGlobalState = null;

    if (tempSavedState && typeof ChannelPanel !== 'undefined') {
      ChannelPanel.setState(tempSavedState, { notify: true });
    }
    _rebuildList();
    if (typeof VolumeViewer !== 'undefined' && VolumeViewer.recompileShaderForActiveChannels) {
      VolumeViewer.recompileShaderForActiveChannels();
    }
    VolumeViewer.triggerRender();
  }

  function _startEditing(customId) {
    let stateToLoad = null;
    if (customId.startsWith('base_')) {
      const idx = parseInt(customId.split('_')[1]);
      if (_baseViews[idx]) stateToLoad = _baseViews[idx].state;
    } else {
      const view = _customViews.find(v => v.id === customId);
      if (view) stateToLoad = view.state;
    }
    
    if (!stateToLoad) return;
    
    // Save global state if we aren't already editing
    if (_editingCustomId === null) {
      _savedGlobalState = _deepCopy(_getGlobalChannels());
    }
    
    _editingCustomId = customId;
    
    // Apply this view's state to the main viewer
    if (typeof ChannelPanel !== 'undefined') {
      ChannelPanel.setState(_deepCopy(stateToLoad), { notify: false });
    }
    
    _rebuildList();
    VolumeViewer.triggerRender();
  }

  function _rebuildList() {
    const list = document.getElementById('decomposition-list');
    if (!list) return;

    // What to focus once the new list exists: the action's request, else the control
    // that held focus before the rebuild. Only when focus was inside the list, so a
    // rebuild driven by a channel slider never pulls focus away from that slider.
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const held = active ? _focusables.find(f => f.el === active) : null;
    const intent = _focusIntent;
    _focusIntent = null;
    const want = held ? (intent || { key: held.key, role: held.role }) : null;

    list.innerHTML = '';
    _canvases = [];
    const focusables = [];
    
    // We use the "real" global state for the single-channel automatic views
    // If we are editing a custom view, the "real" global state is the saved one.
    const baseState = _editingCustomId !== null && _savedGlobalState ? _savedGlobalState : _getGlobalChannels();

    // 1. One view per active channel, 2. the custom views
    const views = _viewDescriptors(baseState);
    views.forEach(v => _createViewItem(list, v.title, v.state, v.color, v.key, focusables));
    _listSignature = _signature(views);

    // 3. Add Custom button
    const btnAdd = document.createElement('button');
    btnAdd.className = 'btn btn-outline btn-sm';
    btnAdd.style.width = '100%';
    btnAdd.style.height = '40px';
    btnAdd.style.borderStyle = 'dashed';
    btnAdd.innerHTML = '<i data-lucide="plus"></i> ';
    btnAdd.appendChild(document.createTextNode(_tr('decomposition.addCombination', 'Add Combination')));
    btnAdd.onclick = () => {
      const newState = _deepCopy(baseState);
      _customViews.push({
        id: 'custom_' + Date.now() + '_' + Math.random(),
        name: _tr('decomposition.customName', 'Custom {n}', { n: _customViews.length + 1 }),
        state: newState
      });
      _rebuildList();
      VolumeViewer.triggerRender();
    };
    list.appendChild(btnAdd);
    focusables.push({ key: null, role: 'add', el: btnAdd });
    _focusables = focusables;

    if (typeof lucide !== 'undefined') {
      if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons([list]);
    }

    if (want) {
      const target = focusables.find(f => f.key === want.key && f.role === want.role)
        || focusables.find(f => f.key === want.key && f.role === 'view')
        || btnAdd;
      if (target.el && target.el.focus) target.el.focus();
    }
  }

  // The views the list shows, in order: one per enabled channel, then the custom ones.
  // Also refreshes the unedited single-channel states from the live channels.
  function _viewDescriptors(baseState) {
    const views = [];
    baseState.forEach((ch, idx) => {
      if (!ch.enabled) return;
      if (!_baseViews[idx]) {
        const singleState = _deepCopy(baseState);
        singleState.forEach((sCh, sIdx) => { sCh.enabled = (sIdx === idx); });
        _baseViews[idx] = { state: singleState, edited: false };
      } else if (!_baseViews[idx].edited) {
        const singleState = _deepCopy(baseState);
        singleState.forEach((sCh, sIdx) => { sCh.enabled = (sIdx === idx); });
        _baseViews[idx].state = singleState;
      }
      const title = _baseViews[idx].edited
        ? _tr('decomposition.channelEdited', 'Channel: {name} (Edited)', { name: ch.name })
        : _tr('decomposition.channel', 'Channel: {name}', { name: ch.name });
      views.push({ key: `base_${idx}`, title, state: _baseViews[idx].state, color: _safeColor(ch.color, '#ffffff') });
    });
    _customViews.forEach(cv => views.push({ key: cv.id, title: cv.name, state: cv.state, color: '#ffffff' }));
    return views;
  }

  // What the list draws for these views, and nothing that only changes pixels.
  function _signature(views) {
    return JSON.stringify([
      _editingCustomId,
      views.map(v => [v.key, v.title, v.color, v.state.map(c => [c.enabled ? 1 : 0, c.name, c.color])])
    ]);
  }

  // Point each existing vignette at its view's current state object (the arrays are
  // replaced, not mutated, when the live channels change).
  function _syncCanvasStates() {
    _canvases.forEach(view => {
      const key = view.key;
      let state = null;
      if (key.startsWith('base_')) {
        const b = _baseViews[parseInt(key.split('_')[1], 10)];
        if (b) state = b.state;
      } else {
        const cv = _customViews.find(v => v.id === key);
        if (cv) state = cv.state;
      }
      if (state) view.state = state;
    });
    _scheduleDecompRender();
  }

  function _createViewItem(container, titleText, state, titleColor, customId, focusables) {
    const item = document.createElement('div');
    item.className = 'decomposition-item';
    item.style.flexShrink = '0';
    item.style.background = 'var(--bg-elevated)';
    item.style.borderRadius = '8px';
    item.style.overflow = 'hidden';
    
    const isEditingThis = (_editingCustomId === customId);
    if (isEditingThis) {
      item.style.border = '2px solid var(--color-primary)';
      item.style.boxShadow = '0 0 0 2px color-mix(in srgb, var(--color-primary) 30%, transparent)';
    } else {
      item.style.border = '1px solid var(--border-default)';
    }
    
    // Header
    const header = document.createElement('div');
    header.style.padding = '6px 8px';
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    header.style.borderBottom = '1px solid var(--border-default)';
    header.style.fontSize = '12px';
    header.style.fontWeight = '600';
    
    const titleSpan = document.createElement('span');
    titleSpan.textContent = titleText;
    titleSpan.style.color = _safeColor(titleColor, '#ffffff');
    header.appendChild(titleSpan);

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '4px';

    if (isEditingThis) {
      const btnDone = document.createElement('button');
      btnDone.className = 'btn btn-primary btn-sm';
      btnDone.style.padding = '0 6px';
      btnDone.style.height = '20px';
      btnDone.style.fontSize = '10px';
      btnDone.innerHTML = '<i data-lucide="check" style="width:12px;height:12px;margin-right:2px;"></i> ';
      btnDone.appendChild(document.createTextNode(_tr('decomposition.done', 'Done')));
      btnDone.onclick = (e) => {
        e.stopPropagation();
        _focusIntent = { key: customId, role: 'view' };
        _stopEditing();
      };
      actions.appendChild(btnDone);
      focusables.push({ key: customId, role: 'done', el: btnDone });
    } else {
      const isBase = customId.startsWith('base_');
      if (isBase) {
        const idx = parseInt(customId.split('_')[1]);
        if (_baseViews[idx] && _baseViews[idx].edited) {
          const btnReset = document.createElement('button');
          btnReset.className = 'btn btn-icon btn-ghost btn-sm';
          btnReset.style.width = '20px';
          btnReset.style.height = '20px';
          btnReset.title = _tr('decomposition.resetOriginal', 'Reset to original');
          btnReset.innerHTML = '<i data-lucide="rotate-ccw" style="width:12px;height:12px;"></i>';
          btnReset.onclick = (e) => {
            e.stopPropagation();
            _focusIntent = { key: customId, role: 'view' };
            _baseViews[idx].edited = false;
            _rebuildList(); VolumeViewer.triggerRender();
          };
          actions.appendChild(btnReset);
          focusables.push({ key: customId, role: 'reset', el: btnReset });
        }
      } else {
        const btnRemove = document.createElement('button');
        btnRemove.className = 'btn btn-icon btn-ghost btn-sm';
        btnRemove.style.width = '20px';
        btnRemove.style.height = '20px';
        btnRemove.title = _tr('decomposition.remove', 'Remove this view');
        btnRemove.setAttribute('aria-label', _tr('decomposition.removeView', 'Remove view: {name}', { name: titleText }));
        btnRemove.innerHTML = '<i data-lucide="trash-2" style="width:12px;height:12px;" aria-hidden="true"></i>';
        btnRemove.onclick = (e) => {
          e.stopPropagation();
          _focusIntent = { key: null, role: 'add' };
          _customViews = _customViews.filter(v => v.id !== customId);
          _rebuildList(); VolumeViewer.triggerRender();
        };
        actions.appendChild(btnRemove);
        focusables.push({ key: customId, role: 'remove', el: btnRemove });
      }
    }
    header.appendChild(actions);
    item.appendChild(header);

    // Canvas Container
    const canvasWrap = document.createElement('div');
    canvasWrap.style.width = '100%';
    canvasWrap.style.aspectRatio = '1 / 1';
    canvasWrap.style.position = 'relative';
    canvasWrap.style.background = '#000';

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvasWrap.appendChild(canvas);
    item.appendChild(canvasWrap);

    // Add markers overlay on the image
    const markersWrap = document.createElement('div');
    markersWrap.style.position = 'absolute';
    markersWrap.style.top = '4px';
    markersWrap.style.left = '6px';
    markersWrap.style.display = 'flex';
    markersWrap.style.flexDirection = 'column';
    markersWrap.style.pointerEvents = 'none';

    state.forEach(ch => {
      if (ch.enabled) {
        const marker = document.createElement('span');
        marker.textContent = ch.name;
        marker.style.color = _safeColor(ch.color, '#ffffff');
        marker.style.fontSize = '12px';
        marker.style.fontWeight = '700';
        marker.style.lineHeight = '1.2';
        marker.style.textShadow = '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000';
        markersWrap.appendChild(marker);
      }
    });
    canvasWrap.appendChild(markersWrap);

    if (!isEditingThis) {
      canvasWrap.style.cursor = 'pointer';
      canvasWrap.title = _tr('decomposition.clickToEdit', 'Click to edit this view');
      canvasWrap.setAttribute('role', 'button');
      canvasWrap.tabIndex = 0;
      canvasWrap.setAttribute('aria-label', _tr('decomposition.editView', 'Edit view: {name}', { name: titleText }));
      canvasWrap.onclick = () => {
        _focusIntent = { key: customId, role: 'done' };
        _startEditing(customId);
      };
      canvasWrap.onkeydown = (e) => {
        if (e.target !== canvasWrap || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
        e.preventDefault();
        _focusIntent = { key: customId, role: 'done' };
        _startEditing(customId);
      };
      focusables.push({ key: customId, role: 'view', el: canvasWrap });
      // Overlay hover effect
      canvasWrap.style.transition = 'opacity 0.2s';
      canvasWrap.onmouseover = () => canvasWrap.style.opacity = '0.85';
      canvasWrap.onmouseout = () => canvasWrap.style.opacity = '1';
    }

    container.appendChild(item);

    _canvases.push({ key: customId, canvas, ctx: canvas.getContext('2d'), state });
  }

  function _applyStateToMaterial(stateArray, material) {
    if (!material.uniforms) return;
    const hexToRgb = (hex) => {
      const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
      return result ? {
        r: parseInt(result[1], 16)/255,
        g: parseInt(result[2], 16)/255,
        b: parseInt(result[3], 16)/255
      } : { r: 1, g: 1, b: 1 };
    };

    for (let i = 0; i < 4; i++) {
      const ch = stateArray[i];
      if (!ch) {
        if (material.uniforms[`en${i}`]) material.uniforms[`en${i}`].value = 0;
        continue;
      }
      if (material.uniforms[`en${i}`]) material.uniforms[`en${i}`].value = ch.enabled ? 1 : 0;
      if (material.uniforms[`color${i}`]) {
        const c = hexToRgb(ch.color);
        if (material.uniforms[`color${i}`].value.setRGB) {
          material.uniforms[`color${i}`].value.setRGB(c.r, c.g, c.b);
        } else {
          material.uniforms[`color${i}`].value.set(c.r, c.g, c.b);
        }
      }
      if (material.uniforms[`min${i}`]) material.uniforms[`min${i}`].value = ch.min;
      if (material.uniforms[`max${i}`]) material.uniforms[`max${i}`].value = ch.max;
      if (material.uniforms[`gamma${i}`]) material.uniforms[`gamma${i}`].value = ch.gamma;
      if (material.uniforms[`opacity${i}`]) material.uniforms[`opacity${i}`].value = ch.opacity;
    }
  }

  function _renderDecompositions(opts) {
    const draft = !!(opts && opts.draft); // ELE-31: half-res live frame during motion
    // A draft leaves the flag set so the trailing full-resolution render still runs.
    if (!draft) _decompDirty = false; // ELE-27: consume the flag at the start of the real render
    _lastDecompRenderTs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (_canvases.length === 0) return;
    if (typeof VolumeViewer === 'undefined') return;

    const renderer = VolumeViewer.getRenderer();
    const scene = VolumeViewer.getScene();
    const camera = VolumeViewer.getCamera();
    const material = VolumeViewer.getMaterial();

    if (!renderer || !scene || !camera || !material) return;

    const pixelRatio = renderer.getPixelRatio() || 1;
    const origWidth = renderer.domElement.width / pixelRatio;
    const origHeight = renderer.domElement.height / pixelRatio;
    const origAspect = camera.aspect;

    // ELE-31: draft frames render the volume into a smaller WebGL buffer (≈4× fewer
    // fragments at 0.5×) and rely on drawImage to upscale into the full-res vignette
    // canvas — soft while dragging, re-sharpened by the trailing full render at rest.
    const scale = draft ? _DECOMP_DRAFT_SCALE : 1;
    // The vignettes share one size, so the WebGL buffer is resized once for them, not once each.
    let bufW = -1, bufH = -1, camAspect = -1;

    for (const view of _canvases) {
      const rect = view.canvas.getBoundingClientRect();
      // A canvas size is an integer: comparing it with a fractional product (browser zoom
      // 110 %, dpr 1.25) would always differ and clear the canvas on every frame.
      const w = Math.round(rect.width * (window.devicePixelRatio || 1));
      const h = Math.round(rect.height * (window.devicePixelRatio || 1));

      if (w === 0 || h === 0) continue;

      // Keep the 2D vignette canvas at full resolution (crisp at rest); only the WebGL
      // render buffer scales down for drafts. Reassigning width/height clears the canvas
      // and is costly, so only do it when the displayed size actually changed.
      if (view.canvas.width !== w || view.canvas.height !== h) {
        view.canvas.width = w;
        view.canvas.height = h;
      }

      const sw = Math.max(1, rect.width * scale);
      const sh = Math.max(1, rect.height * scale);
      if (sw !== bufW || sh !== bufH) {
        renderer.setSize(sw, sh, false);
        bufW = sw; bufH = sh;
      }
      if (w / h !== camAspect) {
        camAspect = w / h;
        camera.aspect = camAspect;
        camera.updateProjectionMatrix();
      }

      _applyStateToMaterial(view.state, material);

      renderer.render(scene, camera);
      // The WebGL canvas is cleared to a TRANSPARENT background (setBackgroundPreset
      // forces clearAlpha 0), so the volume's empty space carries alpha 0. drawImage
      // composites source-over, so without clearing first those transparent regions
      // let the previous frame show through — the embryo's earlier orientations pile
      // up as ghosts as the camera moves. Wipe the vignette before each draw.
      view.ctx.clearRect(0, 0, view.canvas.width, view.canvas.height);
      // Source = the whole (possibly shrunk) WebGL buffer → dest = full vignette canvas.
      view.ctx.drawImage(
        renderer.domElement,
        0, 0, renderer.domElement.width, renderer.domElement.height,
        0, 0, view.canvas.width, view.canvas.height
      );
    }

    // Restore Main View Rendering State
    renderer.setSize(origWidth, origHeight, false);
    camera.aspect = origAspect;
    camera.updateProjectionMatrix();

    // The main view always shows the ACTUAL active channels from ChannelPanel
    _applyStateToMaterial(_getGlobalChannels(), material);
    
    // We MUST render the main scene one last time because the canvas buffer was cleared/overwritten!
    renderer.render(scene, camera);
  }

  function _drawMarkersForState(ctx, state, x, y, width, height, isMain) {
    const fontSize = isMain ? Math.max(24, Math.floor(height * 0.035)) : Math.max(16, Math.floor(height * 0.045));
    ctx.font = `bold ${fontSize}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    
    let textY = y + fontSize * 0.5;
    const textX = x + fontSize * 0.5;
    
    state.forEach(ch => {
      if (ch.enabled) {
        ctx.fillStyle = ch.color;
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = Math.max(2, fontSize * 0.15);
        ctx.strokeText(ch.name, textX, textY);
        ctx.fillText(ch.name, textX, textY);
        textY += fontSize * 1.2;
      }
    });
  }

  function _measurementText(m) {
    const labelText = m.label ? `${m.label}: ` : '';
    // Uncalibrated datasets store the unit 'units': say so rather than claim micrometres.
    const unit = (!m.unit || m.unit === 'um' || m.unit === '\u00b5m') ? '\u00b5m' : m.unit;
    return `${labelText}${m.distance.toFixed(1)} ${unit}`;
  }

  function _drawMeasurementLegend(ctx, measurements, x, y, heightScale) {
    if (!measurements || measurements.length === 0) return;

    // An unfinished measurement stores distance: null; it has nothing to print.
    const visibleMeasurements = measurements.filter(m => m.visible !== false && Number.isFinite(m.distance));
    if (visibleMeasurements.length === 0) return;

    const fontSize = Math.max(16, Math.floor(heightScale * 0.025));
    ctx.font = `bold ${fontSize}px sans-serif`;
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'right';

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;

    let maxTextWidth = 0;
    visibleMeasurements.forEach(m => {
       const metrics = ctx.measureText(_measurementText(m));
       if (metrics.width > maxTextWidth) maxTextWidth = metrics.width;
    });

    const boxPad = fontSize * 0.8;
    const boxHeight = visibleMeasurements.length * (fontSize * 1.5) + boxPad;
    const boxWidth = maxTextWidth + boxPad * 2;

    ctx.fillRect(x - boxWidth, y - boxHeight, boxWidth, boxHeight);
    ctx.strokeRect(x - boxWidth, y - boxHeight, boxWidth, boxHeight);
    ctx.restore();

    let currentY = y - (boxPad * 0.5);

    for (let i = visibleMeasurements.length - 1; i >= 0; i--) {
      const m = visibleMeasurements[i];
      const text = _measurementText(m);
      ctx.fillStyle = _safeColor(m.color, '#ff4d4f');
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(2, fontSize * 0.15);

      const textX = x - boxPad;
      ctx.strokeText(text, textX, currentY);
      ctx.fillText(text, textX, currentY);

      currentY -= (fontSize * 1.5);
    }
  }

  // Geometry of the exported figure for one vignette size. Pure, so the size limits
  // below can be checked before a single pixel is allocated.
  function _exportGeometry(layout, itemSize, count, mainAspect) {
    const padding = 20;
    let cols = 1;
    let rows = count;
    let totalWidth = 0, totalHeight = 0, mainWidth = 0, mainHeight = 0;
    if (layout === 'grid') {
      cols = Math.max(1, Math.ceil(Math.sqrt(count)));
      rows = Math.ceil(count / cols);
      totalWidth = cols * itemSize + (cols + 1) * padding;
      totalHeight = rows * itemSize + (rows + 1) * padding;
    } else if (layout === 'horizontal') {
      mainHeight = itemSize;
      mainWidth = mainHeight * mainAspect;
      totalWidth = padding + mainWidth + padding + count * (itemSize + padding);
      totalHeight = itemSize + padding * 2;
    } else {
      // main-right
      mainHeight = Math.max(800, count * (itemSize + padding) + padding);
      mainWidth = mainHeight * mainAspect;
      const decompWidth = count > 0 ? itemSize + padding * 2 : 0;
      totalWidth = mainWidth + decompWidth;
      totalHeight = mainHeight;
    }
    return {
      padding, cols, rows,
      totalWidth: Math.round(totalWidth), totalHeight: Math.round(totalHeight),
      mainWidth: Math.round(mainWidth), mainHeight: Math.round(mainHeight)
    };
  }

  // Largest vignette size (<= wanted) whose figure, and whose main-view render, stay inside
  // what a canvas and a WebGL drawing buffer can hold. Browsers cap one side near 16384 px
  // and the total near 2^28 px; past that getContext() or the PNG comes back empty.
  const _EXPORT_MAX_SIDE = 16384;
  const _EXPORT_MAX_PIXELS = 120e6;
  function _fitExportSize(layout, wanted, count, mainAspect, maxSide) {
    let itemSize = wanted;
    for (let i = 0; i < 40; i++) {
      const g = _exportGeometry(layout, itemSize, count, mainAspect);
      const side = Math.max(g.totalWidth, g.totalHeight, g.mainWidth, g.mainHeight);
      if (side <= maxSide && g.totalWidth * g.totalHeight <= _EXPORT_MAX_PIXELS) return { itemSize, geometry: g };
      itemSize = Math.floor(itemSize * 0.9);
      if (itemSize < 64) break;
    }
    return null;
  }

  /** The current-or-lossless choice of every export (SPEC §14.7), then the export. */
  async function _exportImageWithChoice() {
    const app = typeof window !== 'undefined' ? window.ViewerApp : null;
    const choice = app && app.askExportQuality ? await app.askExportQuality() : 'current';
    if (!choice) return;
    try {
      if (choice === 'lossless' && app.withLosslessQuality) {
        await app.withLosslessQuality(() => _exportImage());
      } else {
        // The main view and the vignettes are separate renders: a playing timelapse
        // would hand them different frames.
        if (app && app.holdForExport) await app.holdForExport();
        await _exportImage();
      }
    } catch (err) {
      console.error('[DecompositionPanel] Export failed:', err);
      const text = typeof Utils !== 'undefined' && Utils.friendlyErrorText ? Utils.friendlyErrorText(err) : '';
      if (text && typeof ExportManager !== 'undefined' && ExportManager.toast) ExportManager.toast(text);
    }
  }

  async function _exportImage() {
    if (typeof VolumeViewer === 'undefined') return;
    const renderer = VolumeViewer.getRenderer();
    const scene = VolumeViewer.getScene();
    const camera = VolumeViewer.getCamera();
    const material = VolumeViewer.getMaterial();
    if (!renderer || !scene || !camera || !material) return;

    // The main picture is the view as displayed: the canvas's own aspect, not whatever
    // aspect the camera was last given by a vignette render.
    const shown = renderer.domElement.getBoundingClientRect();
    const mainAspect = shown.width > 0 && shown.height > 0 ? shown.width / shown.height : camera.aspect;

    // Get active volume resolution or default to 1024
    const activeVol = VolumeViewer.getSamplingVolume?.();
    let itemSize = 1024;
    if (activeVol && activeVol.width) {
      itemSize = Math.max(activeVol.width, activeVol.height || 0);
    }
    // Clamp to a safe range (512 to 4096) to prevent context loss or memory crashes
    itemSize = Math.max(512, Math.min(4096, itemSize));

    const layout = _exportLayout;
    let maxSide = _EXPORT_MAX_SIDE;
    try {
      const gl = renderer.getContext && renderer.getContext();
      if (gl && gl.getParameter) {
        maxSide = Math.min(maxSide, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || maxSide, gl.getParameter(gl.MAX_TEXTURE_SIZE) || maxSide);
        const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
        if (vp && vp.length) maxSide = Math.min(maxSide, vp[0], vp[1]);
      }
    } catch (_) { /* keep the conservative default */ }

    const fit = _fitExportSize(layout, itemSize, _canvases.length, mainAspect, maxSide);
    if (!fit) {
      console.warn('[DecompositionPanel] Export skipped: the figure cannot fit in a canvas at any vignette size.');
      if (typeof ExportManager !== 'undefined' && ExportManager.toast) {
        ExportManager.toast(_tr('decomposition.exportTooLarge', 'Too many views to export as one image. Remove some and try again.'));
      }
      return;
    }
    if (fit.itemSize < itemSize) {
      console.debug(`[DecompositionPanel] Export vignettes reduced from ${itemSize} to ${fit.itemSize} px to fit the canvas limits.`);
    }
    itemSize = fit.itemSize;
    const { padding, cols, totalWidth, totalHeight } = fit.geometry;
    const exportMainWidth = fit.geometry.mainWidth;
    const exportMainHeight = fit.geometry.mainHeight;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = totalWidth;
    exportCanvas.height = totalHeight;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) {
      console.warn('[DecompositionPanel] Export skipped: the browser refused a 2D canvas of', totalWidth, 'x', totalHeight);
      return;
    }

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, totalWidth, totalHeight);

    // Main picture: the viewer's own tiled export (the screen's pose and framing at the
    // figure's size, no single GL buffer that could be clamped). Channels are the live ones.
    if (layout !== 'grid') {
      _applyStateToMaterial(_getGlobalChannels(), material);
      let mainImage;
      try {
        mainImage = await VolumeViewer.renderViewImage({ width: exportMainWidth, height: exportMainHeight, background: '#000000' });
      } catch (err) {
        console.warn('[DecompositionPanel] Export stopped: the main view could not be rendered.', err);
        if (typeof ExportManager !== 'undefined' && ExportManager.toast) {
          ExportManager.toast(_tr('decomposition.exportMainFailed', 'The main view could not be rendered.'));
        }
        return;
      }
      const mainX = layout === 'horizontal' ? padding : 0;
      const mainY = layout === 'horizontal' ? padding : 0;
      ctx.drawImage(mainImage, mainX, mainY, exportMainWidth, exportMainHeight);
      _drawMarkersForState(ctx, _getGlobalChannels(), mainX, mainY, exportMainWidth, exportMainHeight, true);
      mainImage.width = 0; mainImage.height = 0;
    }

    const pixelRatio = renderer.getPixelRatio() || 1;
    const origWidth = renderer.domElement.width / pixelRatio;
    const origHeight = renderer.domElement.height / pixelRatio;
    const origAspect = camera.aspect;

    // setSize multiplies by the pixel ratio: at 2× a 5000 px main picture asks for a
    // 10000 px buffer, the browser clamps the buffer while the GL viewport keeps the
    // requested size, and drawImage then shows only a magnified corner of the scene.
    // Export at ratio 1 so the buffer is exactly the size asked for.
    renderer.setPixelRatio(1);

    // The live viewer is resized and its uniforms rewritten below; whatever goes wrong
    // in between, it must come back as it was.
    try {
      // Draw Decompositions at High-Res
      renderer.setSize(itemSize, itemSize, false);
      camera.aspect = 1;
      camera.updateProjectionMatrix();

      for (let i = 0; i < _canvases.length; i++) {
        let currentX = 0, currentY = 0;

        if (layout === 'grid') {
          const c = i % cols;
          const r = Math.floor(i / cols);
          currentX = padding + c * (itemSize + padding);
          currentY = padding + r * (itemSize + padding);
        } else if (layout === 'horizontal') {
          currentX = padding + exportMainWidth + padding + i * (itemSize + padding);
          currentY = padding;
        } else {
          // main-right
          currentX = exportMainWidth + padding;
          currentY = padding + i * (itemSize + padding);
        }

        const view = _canvases[i];
        _applyStateToMaterial(view.state, material);

        renderer.render(scene, camera);
        ctx.drawImage(renderer.domElement, currentX, currentY, itemSize, itemSize);

        _drawMarkersForState(ctx, view.state, currentX, currentY, itemSize, itemSize, false);

        ctx.strokeStyle = '#333333';
        ctx.lineWidth = 2;
        ctx.strokeRect(currentX, currentY, itemSize, itemSize);
      }
    } finally {
      // 3. Restore Main View Screen State
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(origWidth, origHeight, false);
      camera.aspect = origAspect;
      camera.updateProjectionMatrix();
      _applyStateToMaterial(_getGlobalChannels(), material);
      renderer.render(scene, camera);
    }

    // 4. Draw Measurement Legend
    const measurements = (typeof VolumeViewer !== 'undefined' && VolumeViewer.getMeasurementState) ? VolumeViewer.getMeasurementState() : [];
    let legendX, legendY, heightScale;
    if (layout === 'main-right') {
       legendX = exportMainWidth - 20;
       legendY = exportMainHeight - 20;
       heightScale = exportMainHeight;
    } else if (layout === 'horizontal') {
       legendX = padding + exportMainWidth - 20;
       legendY = padding + exportMainHeight - 20;
       heightScale = exportMainHeight;
    } else {
       legendX = totalWidth - padding - 20;
       legendY = totalHeight - padding - 20;
       heightScale = totalHeight;
    }
    _drawMeasurementLegend(ctx, measurements, legendX, legendY, heightScale);

    // 5. Trigger download. toBlob encodes off the main thread's critical path and avoids
    // building a multi-megabyte base64 string the way toDataURL does.
    exportCanvas.toBlob(blob => {
      if (!blob) {
        console.warn('[DecompositionPanel] The browser could not encode the exported image.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `decomposition_${layout}_${Date.now()}.png`;
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  }

  return {
    init,
    toggle,             // public toggle for the decompose-channels tool plugin
    dispose,            // LEAK-015: release post-render hook + canvases on teardown
    isOpen: () => _isOpen
  };
})();

document.addEventListener('DOMContentLoaded', () => DecompositionPanel.init());
