/* ============================================================
   IRIBHM Microscopy Platform — Timeline Player
   ============================================================ */

const Timeline = (() => {
  let _totalFrames = 0;
  // The window of the series the scrubber offers (inclusive, ABSOLUTE frame indices).
  // Frames stay absolute for every consumer; only the track, the clamps, the loop and
  // the keys are relative to this window. Whole series unless a `range` option narrows it.
  let _start = 0;
  let _end = 0;
  let _currentFrame = 0;
  let _isPlaying = false;
  let _playTimer = null;
  let _lastTime = 0;

  // Playback holds still while the consumer is still fetching the frame it was last
  // asked for. Without this the clock advances on wall time alone: a native-resolution
  // timepoint costs ~600 ms to stream, so by the time it lands the head has already
  // moved ~6 frames on and the loader is sent chasing a different one — the viewer
  // then never presents two consecutive frames, and never a finished one.
  let _stalled = false;
  let _stalledSince = 0;
  // A consumer that dies mid-load must not freeze the scrubber for good.
  const MAX_STALL_MS = 15000;
  // A single step must stay a single step. Any hitch — a load, a GC pause, a hidden
  // tab — otherwise lands as one huge dt and skips a run of frames outright.
  const MAX_STEP_MS = 250;

  // Rates offered by the speed toggle, in timepoints per second. A live dataset
  // streams a whole volume per frame, so the useful end of the range is the slow
  // one — half a frame per second to follow a division — while the fast end is a
  // ceiling the streamer reaches only on a resident buffer. DEFAULT_FPS is 10
  // because that is exactly the fixed rate the player ran at before this control
  // existed (slider value 5 × 2 fps): playback is unchanged until asked otherwise.
  const SPEED_STEPS = [0.5, 1, 2, 5, 10, 20];
  const DEFAULT_FPS = 10;
  let _speedSteps = SPEED_STEPS.slice();

  let _onChangeCallback = null;
  let _options = {};

  // DOM elements
  let container, btnPlay, timeDisplay, scrubberTrack, scrubberFill, scrubberHandle, scrubberBuffer, sliderSpeed, sliderSmooth, btnSpeed;

  function init(containerId, options, onChange) {
    container = document.getElementById(containerId);
    if (!container) return;
    
    _options = Object.assign({
      totalFrames: 10,
      showSpeed: false,
      showSmooth: false,
      speedToggle: false,
      stepped: false,
      speedValue: 5,
      smoothValue: 0,
      speedFps: DEFAULT_FPS,
      speedSteps: null,
      speedMin: 1,
      speedMax: 10,
      smoothMin: 0,
      smoothMax: 9
    }, options || {});

    // EDGE-040: coerce caller-supplied numerics so a NaN/undefined option can't
    // poison the scrubber (Math.max(1, NaN) is NaN) or playback. Defaults: 1 frame,
    // speed 5, smooth 0.
    const tf = Number(_options.totalFrames);
    _totalFrames = (Number.isFinite(tf) && tf > 0) ? Math.floor(tf) : 1;
    _start = 0;
    _end = _totalFrames - 1;
    const rs = Number(_options.range?.start);
    const re = Number(_options.range?.end);
    if (Number.isInteger(rs) && Number.isInteger(re) && rs >= 0 && re <= _end && rs <= re) {
      _start = rs;
      _end = re;
    }
    _options.speedValue = Number.isFinite(Number(_options.speedValue)) ? Number(_options.speedValue) : 5;
    _options.smoothValue = Number.isFinite(Number(_options.smoothValue)) ? Number(_options.smoothValue) : 0;
    // Same rule for the toggle: a rate of 0 or NaN would freeze the playhead in a
    // way no control can recover from, since every step multiplies by it.
    const steps = Array.isArray(_options.speedSteps)
      ? _options.speedSteps.map(Number).filter(v => Number.isFinite(v) && v > 0).sort((a, b) => a - b)
      : [];
    _speedSteps = steps.length ? steps : SPEED_STEPS.slice();
    const fps = Number(_options.speedFps);
    _options.speedFps = (Number.isFinite(fps) && fps > 0) ? fps : DEFAULT_FPS;
    _onChangeCallback = onChange;
    _currentFrame = _start;
    _isPlaying = false;
    _stalled = false;

    _renderDOM();
    _bindEvents();
    _bindLanguage();
    _syncSpeedButton();
    _updateTicks();
    _updateUI(_start, false);
  }

  // §8: I18n is a global LEXICAL binding — reachable by its bare name from any
  // script on the page, but never a property of `window`. It is also absent from
  // the standalone widget demo, hence the guard and the caller-supplied fallback.
  function _tr(key, fallback) {
    if (typeof I18n === 'undefined' || typeof I18n.t !== 'function') return fallback;
    const value = I18n.t(key);
    return (value && value !== key) ? value : fallback;
  }

  function _lang() {
    if (typeof I18n === 'undefined' || typeof I18n.getLanguage !== 'function') return 'en';
    return I18n.getLanguage() || 'en';
  }

  // Registered once for the module: I18n keeps listeners for the lifetime of the
  // page with no way to detach, so a per-init subscription would stack up.
  let _langBound = false;
  function _bindLanguage() {
    if (_langBound || typeof I18n === 'undefined' || typeof I18n.onLanguageChange !== 'function') return;
    _langBound = true;
    I18n.onLanguageChange(() => {
      _syncSpeedButton();
      _syncPlayButton();
      _syncScrubberLabel();
    });
  }

  let _lastTickFrame = NaN;

  function _renderDOM() {
    // The container's markup is replaced below, so any pooled buffer segment is about to be
    // detached: start the pool over with the new scrubber.
    _bufSegPool = [];
    container.innerHTML = `
      <div class="viewer-timeline" style="width:100%; display:flex; align-items:center;">
        <div class="play-controls" style="display:flex; align-items:center; gap:8px;">
          <button type="button" class="btn btn-icon btn-ghost" id="timeline-btn-play">
            <i data-lucide="play" id="timeline-icon-play"></i>
          </button>
          ${_options.speedToggle ? `
          <button type="button" class="btn btn-ghost btn-sm timeline-speed" id="timeline-btn-speed">
            <i data-lucide="gauge"></i><span class="timeline-speed-value"></span>
          </button>` : ''}
          <span class="timeline-time" id="timeline-time-display">000 / 000</span>
        </div>
        <div class="scrubber-container flex-1 mx-4">
          <div class="scrubber-track ${_options.stepped ? 'scrubber-stepped' : ''}" id="timeline-scrubber-track" role="slider" tabindex="0" aria-orientation="horizontal" aria-valuemin="0">
            <div class="scrubber-buffer" id="timeline-scrubber-buffer"></div>
            <div class="scrubber-fill" id="timeline-scrubber-fill" style="width:0%;"></div>
            <div class="scrubber-handle" id="timeline-scrubber-handle" style="left:0%;"></div>
          </div>
        </div>
        ${(_options.showSpeed || _options.showSmooth) ? `
        <div class="timeline-sliders flex flex-col gap-2 ml-2 mr-2 justify-center">
          ${_options.showSpeed ? `
          <div class="flex items-center gap-2">
            <span class="text-[10px] font-bold text-muted w-14 text-right tracking-wider">SPEED</span>
            <input type="range" id="timeline-slider-speed" min="${_options.speedMin}" max="${_options.speedMax}" value="${_options.speedValue}" class="range-slider" style="width: 70px;">
          </div>` : ''}
          ${_options.showSmooth ? `
          <div class="flex items-center gap-2">
            <span class="text-[10px] font-bold text-primary w-14 text-right tracking-wider">SMOOTH</span>
            <input type="range" id="timeline-slider-smooth" min="${_options.smoothMin}" max="${_options.smoothMax}" value="${_options.smoothValue}" class="range-slider" style="width: 70px;">
          </div>` : ''}
        </div>` : ''}
      </div>
    `;

    btnPlay = container.querySelector('#timeline-btn-play');
    timeDisplay = container.querySelector('#timeline-time-display');
    scrubberTrack = container.querySelector('#timeline-scrubber-track');
    scrubberFill = container.querySelector('#timeline-scrubber-fill');
    scrubberHandle = container.querySelector('#timeline-scrubber-handle');
    scrubberBuffer = container.querySelector('#timeline-scrubber-buffer');
    sliderSpeed = container.querySelector('#timeline-slider-speed');
    sliderSmooth = container.querySelector('#timeline-slider-smooth');
    btnSpeed = container.querySelector('#timeline-btn-speed');
    _ariaCache = {};

    _syncPlayButton();
    _syncScrubberLabel();
    if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons(container);
  }

  // The playhead moves every animation frame during playback, the frame it shows a few
  // times a second: write an ARIA attribute only when its value changes, so a focused
  // slider is not re-announced (nor the DOM touched) sixty times a second for nothing.
  let _ariaCache = {};
  function _setAria(el, name, value) {
    if (!el) return;
    const v = String(value);
    const key = `${el.id}|${name}`;
    if (_ariaCache[key] === v) return;
    _ariaCache[key] = v;
    el.setAttribute(name, v);
  }

  function _syncPlayButton() {
    if (!btnPlay) return;
    const label = _isPlaying ? _tr('viewer.pause', 'Pause') : _tr('viewer.play', 'Play');
    _setAria(btnPlay, 'aria-label', label);
    _setAria(btnPlay, 'title', label);
  }

  function _syncScrubberLabel() {
    _setAria(scrubberTrack, 'aria-label', _tr('viewer.timepoint', 'Timepoint'));
  }

  /** Frames per second the playhead advances at.
   *
   *  Two independent controls feed this. The SPEED slider (tracking page) has
   *  always meant 2..20 fps over its 1..10 range, and that mapping is preserved
   *  exactly. The speed toggle (live viewer) carries the rate itself. With
   *  neither present the historical fixed rate of 10 fps applies. */
  function _playbackFps() {
    if (_options.speedToggle) return _options.speedFps;
    return (_options.showSpeed ? _options.speedValue : 5) * 2;
  }

  function _formatRate(fps) {
    if (Number.isInteger(fps)) return String(fps);
    // The slow steps are fractional, and a French reader expects "0,5" — an
    // unknown language tag throws RangeError, so fall back to the raw number.
    try { return fps.toLocaleString(_lang(), { maximumFractionDigits: 2 }); }
    catch { return String(fps); }
  }

  function _speedLabel(fps) {
    return `${_formatRate(fps)} ${_tr('viewer.fpsUnit', 'fps')}`;
  }

  function _syncSpeedButton() {
    if (!btnSpeed) return;
    const label = _speedLabel(_options.speedFps);
    const value = btnSpeed.querySelector('.timeline-speed-value');
    if (value) value.textContent = label;
    const title = `${_tr('viewer.playbackSpeed', 'Playback speed')} — ${label}`;
    btnSpeed.title = title;
    btnSpeed.setAttribute('aria-label', title);
  }

  /** Step to the next preset rate, wrapping at the top. Comparing on ">" rather
   *  than an index keeps a restored rate that is not one of the presets usable:
   *  it lands on the first preset above it instead of being rejected. */
  function _cycleSpeed() {
    const next = _speedSteps.find(v => v > _options.speedFps + 1e-9);
    setSpeed(next === undefined ? _speedSteps[0] : next);
  }

  /** Set the playback rate in frames per second, whichever control is mounted.
   *  On the slider lane the rate has to be pushed back through the 1..10 → 2..20
   *  mapping, or the caller would set a value that reads back unchanged. */
  function setSpeed(fps) {
    const value = Number(fps);
    if (!Number.isFinite(value) || value <= 0) return;
    if (_options.speedToggle) {
      _options.speedFps = value;
      _syncSpeedButton();
    } else {
      _options.speedValue = Math.max(_options.speedMin, Math.min(_options.speedMax, value / 2));
      if (sliderSpeed) sliderSpeed.value = String(_options.speedValue);
    }
    if (_onChangeCallback) {
      _onChangeCallback({ frame: _currentFrame, isPlaying: _isPlaying, speed: _options.speedValue, smooth: _options.smoothValue, fps: _playbackFps() });
    }
  }

  function getSpeed() {
    return _playbackFps();
  }

  function getSmoothing() {
    return _options.showSmooth ? _options.smoothValue : 0;
  }

  // `floor` is the playback snap: a frame is shown from its own index up to the next,
  // so every frame of a loop (the first and last included) lasts the same time.
  function snapFrame(f, forceInteger = false, floor = false) {
    const smoothing = getSmoothing();
    const step = (forceInteger || smoothing <= 0) ? 1 : 1 / (smoothing + 1);
    if (floor) return Math.floor(f / step + 1e-9) * step;
    if (forceInteger || smoothing <= 0) return Math.round(f);
    return Math.round(f / step) * step;
  }

  function _updateTicks() {
    if (!_options.stepped) return;
    const smoothing = getSmoothing();
    const steps = Math.max(1, (_end - _start) * (smoothing + 1));
    scrubberTrack.style.setProperty('--tick-size', `${100 / steps}%`);
  }

  function _updateUI(f, notify = true) {
    const pct = (_end > _start) ? ((f - _start) / (_end - _start)) * 100 : 0;
    scrubberHandle.style.left = `${pct}%`;
    scrubberFill.style.width = `${pct}%`;

    const label = getSmoothing() > 0 ? f.toFixed(1) : String(Math.round(f)).padStart(3, '0');
    timeDisplay.textContent = `${label} / ${String(_end).padStart(3, '0')}`;

    // The slider speaks the same indices the display shows (first frame 0), so a
    // screen-reader user and a sighted one name a timepoint alike.
    const last = _end;
    const spoken = getSmoothing() > 0 ? f.toFixed(1) : String(Math.round(f));
    _setAria(scrubberTrack, 'aria-valuemin', _start);
    _setAria(scrubberTrack, 'aria-valuemax', last);
    _setAria(scrubberTrack, 'aria-valuenow', spoken);
    _setAria(scrubberTrack, 'aria-valuetext', `${spoken} / ${last}`);

    if (notify && _onChangeCallback) {
      _onChangeCallback({ frame: f, isPlaying: _isPlaying, speed: _options.speedValue, smooth: _options.smoothValue, fps: _playbackFps() });
    }
  }

  function setFrame(f, forceInteger = false, notify = true) {
    const clamped = Math.max(_start, Math.min(_end, f));
    const snapped = snapFrame(clamped, forceInteger);
    
    // Preserve fractional time accumulation during playback
    if (forceInteger) {
      _currentFrame = snapped;
    } else {
      _currentFrame = clamped;
    }

    _updateUI(snapped, notify);
  }

  function setPlayIcon(icon) {
    if (!btnPlay) return;
    btnPlay.innerHTML = `<i data-lucide="${icon}"></i>`;
    if (window.lucide) {
      if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons(btnPlay);
    }
    _syncPlayButton();
  }

  function play() {
    if (_isPlaying) return;
    _isPlaying = true;
    setPlayIcon('pause');
    
    _lastTime = performance.now();
    _lastTickFrame = NaN;
    let _playPos = _currentFrame;
    let _lastSet = _currentFrame;
    // PERF-025: requestAnimationFrame loop instead of setInterval(50ms) — it
    // auto-throttles in background tabs (no drift / wasted ticks) and syncs to the
    // render cadence; the dt-based advance keeps playback speed correct.
    const tick = () => {
      if (!_isPlaying) { _playTimer = null; return; }
      const now = performance.now();
      // Keep the clock ticking but stop it accumulating: the head stays put until the
      // frame it already asked for is on screen. Bounded so a wedged consumer can't
      // freeze playback for good.
      if (_stalled && (now - _stalledSince) < MAX_STALL_MS) {
        _lastTime = now;
        _playTimer = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(now - _lastTime, MAX_STEP_MS);
      _lastTime = now;

      // Someone moved the head (setFrame) while playing: continue from there.
      if (_currentFrame !== _lastSet) _playPos = _currentFrame;
      _playPos += _playbackFps() * (dt / 1000);
      const span = _end - _start + 1;
      if (_playPos >= _end + 1) _playPos = _start + ((_playPos - _start) % span); // loop
      // The playhead moves every animation frame but the shown frame does not: tell the
      // consumer only when the (snapped) frame it would display actually changed.
      const shown = Math.min(_end, snapFrame(Math.max(_start, _playPos), false, true));
      const changed = shown !== _lastTickFrame;
      _lastTickFrame = shown;
      setFrame(shown, false, changed);
      _lastSet = _currentFrame;
      _playTimer = requestAnimationFrame(tick);
    };
    _playTimer = requestAnimationFrame(tick);
  }

  /** Hold the playhead while the consumer streams the frame it was last handed.
   *  A no-op when paused — `tick` is the only reader — so callers need not track
   *  whether playback is running. */
  function setStalled(v) {
    const next = Boolean(v);
    if (next === _stalled) return;
    _stalled = next;
    if (next) _stalledSince = performance.now();
  }

  function _stopPlayback() {
    _isPlaying = false;
    setStalled(false);
    if (_playTimer) {
      cancelAnimationFrame(_playTimer);
      _playTimer = null;
    }
    setPlayIcon('play');
  }

  function pause() {
    _stopPlayback();
    setFrame(_currentFrame, true, true);
  }

  // Keys of the focused scrubber, as the ARIA slider pattern defines them. Only the
  // track listens — never the document — so the arrows keep their meaning everywhere
  // else (the 3D canvas, a Compare host, the sidebar's own sliders).
  const PAGE_STEP = 10;
  function _keyTarget(key, frame) {
    switch (key) {
      case 'ArrowLeft': case 'ArrowDown': return frame - 1;
      case 'ArrowRight': case 'ArrowUp': return frame + 1;
      case 'PageDown': return frame - PAGE_STEP;
      case 'PageUp': return frame + PAGE_STEP;
      case 'Home': return _start;
      case 'End': return _end;
      default: return null;
    }
  }

  function togglePlay() {
    if (_isPlaying) pause();
    else play();
  }

  function _bindEvents() {
    btnPlay.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      togglePlay();
    });
    // Enter / Space on the focused button raise a click with detail 0; a mouse or touch click
    // (detail > 0) was already handled on pointerdown above.
    btnPlay.addEventListener('click', (e) => {
      if (e.detail === 0) togglePlay();
    });
    
    let _dragPointerId = null;

    const _scrubTo = (clientX) => {
      const rect = scrubberTrack.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      setFrame(_start + pct * (_end - _start), false, true);
    };

    scrubberTrack.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      _dragPointerId = e.pointerId;
      pause();
      _scrubTo(e.clientX);
      try { scrubberTrack.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
    });

    scrubberTrack.addEventListener('pointermove', (e) => {
      if (e.pointerId !== _dragPointerId) return;
      _scrubTo(e.clientX);
    });

    // pointercancel matters as much as pointerup on touch: the browser can claim the
    // gesture (scroll, back-swipe) and then no pointerup ever comes — the scrubber
    // would stay armed and keep following the next unrelated move.
    const _endScrub = (e) => {
      if (e.pointerId !== _dragPointerId) return;
      _dragPointerId = null;
      try { scrubberTrack.releasePointerCapture(e.pointerId); } catch (_) { /* already released */ }
      setFrame(_currentFrame, true, true);
    };
    scrubberTrack.addEventListener('pointerup', _endScrub);
    scrubberTrack.addEventListener('pointercancel', _endScrub);

    scrubberTrack.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = _keyTarget(e.key, Math.round(_currentFrame));
      if (target === null) return;
      e.preventDefault();
      // Stopped without the notification pause() sends: the consumer is told once,
      // about the frame the key asked for, not first about the one it leaves.
      if (_isPlaying) _stopPlayback();
      setFrame(target, true, true);
    });

    // 'click', not 'pointerdown' like the play button: it is the only event the
    // keyboard also raises, so Enter/Space on the focused button cycles too.
    if (btnSpeed) {
      btnSpeed.addEventListener('click', (e) => {
        e.preventDefault();
        _cycleSpeed();
      });
    }

    if (sliderSpeed) {
      sliderSpeed.addEventListener('input', () => {
        _options.speedValue = parseFloat(sliderSpeed.value);
        if (_onChangeCallback) _onChangeCallback({ frame: _currentFrame, speed: _options.speedValue, smooth: _options.smoothValue, fps: _playbackFps() });
      });
    }

    if (sliderSmooth) {
      sliderSmooth.addEventListener('input', () => {
        _options.smoothValue = parseInt(sliderSmooth.value, 10);
        _updateTicks();
        setFrame(_currentFrame, true, true);
      });
    }
  }

  // Buffered frames are NOT a prefix: a series fills around the playhead and loses
  // frames again to eviction, so a single width can't describe it. Segments are
  // reused from a pool and only their left/width are written — a style ATTRIBUTE,
  // which the strict CSP allows (style-src-attr), unlike an injected <style>.
  let _bufSegPool = [];

  function _coalesce(sorted) {
    const out = [];
    for (const f of sorted) {
      const last = out[out.length - 1];
      if (last && f === last[1] + 1) last[1] = f;
      else out.push([f, f]);
    }
    return out;
  }

  function _paintSegments(ranges) {
    if (!scrubberBuffer) return;
    const denom = Math.max(1, _end - _start);
    ranges.forEach((r, i) => {
      let el = _bufSegPool[i];
      if (!el) {
        el = document.createElement('span');
        el.className = 'scrubber-buffer-seg';
        scrubberBuffer.appendChild(el);
        _bufSegPool[i] = el;
      }
      // Frame i owns [i-0.5, i+0.5] so the playhead, which sits at i/(N-1), stays
      // inside the segment that represents it.
      const left = Math.max(0, (r[0] - _start - 0.5) / denom) * 100;
      const right = Math.min(1, (r[1] - _start + 0.5) / denom) * 100;
      el.style.left = `${left}%`;
      el.style.width = `${Math.max(0, right - left)}%`;
      el.style.display = '';
    });
    for (let i = ranges.length; i < _bufSegPool.length; i++) _bufSegPool[i].style.display = 'none';
  }

  /** Accepts a Set/Array of frame indices, or a count (legacy callers such as
   *  widgets.html), which is drawn as the prefix [0, n-1] it used to mean. */
  function updateBuffer(buffered) {
    if (!scrubberBuffer) return;
    if (typeof buffered === 'number') {
      _paintSegments(buffered > 0 ? [[_start, Math.min(_end, _start + buffered - 1)]] : []);
      return;
    }
    if (!buffered) { _paintSegments([]); return; }
    const frames = [...buffered].filter(f => Number.isFinite(f) && f >= _start && f <= _end).sort((a, b) => a - b);
    _paintSegments(_coalesce(frames));
  }

  function clearBuffer() { _paintSegments([]); }
  
  function getFrame() {
    return snapFrame(_currentFrame, false);
  }

  function getRange() {
    return { start: _start, end: _end };
  }

  return { init, updateBuffer, clearBuffer, setFrame, play, pause, getFrame, getRange, setStalled, getSpeed, setSpeed };
})();
