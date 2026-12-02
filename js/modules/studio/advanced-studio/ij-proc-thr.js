/* ij-proc-thr.js — package thr (wave 3): Auto Threshold, Auto Local Threshold, Binary Median.
 *
 * Loaded on the page AND in the worker (ij-worker.js loads it in its own try/catch: a failure here disables the package's
 * commands, it never takes the Advanced view down). Pure: no DOM; the operations are registered with IJOpRegistry.define.
 *
 *   autoThresholdLevel     compute  Image › Adjust › Auto Threshold: the level of a method on the histogram of the selection
 *   autoThreshold          pixel    8-bit: the binary image of a level, in place (255 = objects)
 *   autoThresholdMask      newdoc   16-bit: the 8-bit mask of a level
 *   autoThresholdTryAll    newdoc   "Try all": a montage of every method's result (one panel per method)
 *   autoLocalThreshold     pixel    Image › Adjust › Auto Local Threshold, 8-bit, in place (255 = objects)
 *   autoLocalThresholdTryAll newdoc "Try all" of the local methods
 *   binaryMedian           pixel    Process › Binary › Median: Binary.median (refuses a non-binary image, as Binary.setup does)
 *   thrIsBinary            compute  is the channel 0 / 255 only? (Binary Options offers "Do:" only then)
 *
 * References: ImageJ 1.54p (public domain) ij.process.AutoThresholder, ij.plugin.filter.Binary, ij.plugin.filter.RankFilters
 * (the circular kernel); Auto Local Threshold from the papers (Bernsen 1986, Niblack 1986, Sauvola & Pietikäinen 2000,
 * Phansalkar et al. 2011, Otsu 1979; Contrast, Mean, Median and MidGrey are the textbook rules) and checked against the
 * outputs of Fiji's plugin recorded in tests/fixtures/ij-wave3/fiji/autolocalthreshold (the plugin's code was not read).
 *
 * Determinism: every operation is a pure function of its parameters and of the pixels it reads (a pixel's apron is its true
 * reach: the kernel radius), nothing reads a clock, a random number or the display state (the Try all montage and the levels it draws are functions of the
 * params and the pixels alone).
 */
(function (root) {
  'use strict';
  const R = root.IJOpRegistry;
  if (!R) return;

  function ijError(code, message) { const e = new Error(message || code); e.code = code; return e; }
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const dep = (name) => { const m = root[name]; if (!m) throw ijError('IJ_MODULE_MISSING', 'module ' + name + ' is not loaded'); return m; };

  // ── methods ────────────────────────────────────────────────────────────────────────────────────────────────
  // Image › Adjust › Auto Threshold (Fiji): the list of the dialog, in Fiji's order (`fiji-dialogs.json`), "Try all" first.
  const FIJI_METHODS = ['Default', 'Huang', 'Huang2', 'Intermodes', 'IsoData', 'Li', 'MaxEntropy', 'Mean', 'MinError(I)', 'Minimum',
    'Moments', 'Otsu', 'Percentile', 'RenyiEntropy', 'Shanbhag', 'Triangle', 'Yen'];
  const LOCAL_METHODS = ['Bernsen', 'Contrast', 'Mean', 'Median', 'MidGrey', 'Niblack', 'Otsu', 'Phansalkar', 'Sauvola'];

  /** The level a Fiji Auto Threshold method finds on a histogram (256 bins, or the 65 536 of a 16-bit image).
   *  "Default" is the ORIGINAL ImageJ IsoData (AutoThresholder.IJDefault), not the modified one of ImageJ's own Threshold
   *  window: Fiji's recorded levels (`fiji/autothreshold`) say so on 8 and 16 bits; every other method is
   *  AutoThresholder's. A 16-bit histogram uses no "− 1" in the bilevel rule (ImageProcessor.setAutoThreshold, addOne). */
  function fijiLevel(counts, method, hist16, check) {
    const T = dep('IJThreshold');
    // `check` (throws IJ_CANCELLED) is reached from inside the O(n²) scans of a 16-bit histogram (IJThreshold.level)
    const o = { bilevelSubtractOne: !hist16, check };
    return method === 'Default' ? T.levelIJDefault(counts, o) : T.level(counts, method, o);
  }

  function checkFijiMethod(m) {
    if (FIJI_METHODS.indexOf(m) < 0) throw ijError('IJ_BAD_ARGS', 'method');
  }

  // ── Auto Threshold ─────────────────────────────────────────────────────────────────────────────────────────

  // The histogram Fiji's Auto Threshold runs on: 256 bins on 8 bits, the full 65 536 on 16 bits (trimmed by getThreshold),
  // of the selection when there is one; "Ignore black / white" empty the first / last bin (0 and 255, 0 and 65535).
  //
  // NOT checked against a recording of Fiji (no fixture has them), so they are our reading, not a measured fact:
  //  - a selection limits the histogram AND the pixels written (the 16-bit mask is zeroed outside it);
  //  - on 16 bits "Ignore black / white" empties bins 0 and 65535 of the full histogram (Fiji may instead drop the end bins of
  //    the TRIMMED histogram);
  //  - an inverting LUT is ignored: the objects follow "White objects on black background" alone (Fiji's own `call` text says
  //    "255 objects unless the LUT is inverted").
  // Known deviation, measured against fiji/autothreshold (pinned by tests/js/test_ij_thr_methods.mjs): the Li level of an 8-bit image
  // differs from Fiji's on two inputs — vessels_8bit (ours 83, Fiji 82) and blobs_8bit with "Ignore black" and "Ignore white" both
  // ticked (34 mask pixels); Li & Tam iterations with other roundings / tolerances did not give Fiji's 82 / 118 / 53. Every other
  // method and every 16-bit level (Li included) agrees.
  function histogramOf(view, c, roi, io, p) {
    const bd = view.bitDepth;
    if (bd !== 8 && bd !== 16) throw ijError('IJ_THR_32BIT', 'Auto Threshold needs an 8-bit or a 16-bit image');
    const ch = { width: view.width, height: view.height, bitDepth: bd, data: view.channels[c].data };
    const mask = roi && io ? io.roiMask(roi) : null;
    const hs = dep('IJThreshold').histogram(ch, { maskBox: mask, histogram16: bd === 16 });
    const counts = hs.counts;
    if (p.ignoreBlack) counts[0] = 0;
    if (p.ignoreWhite) counts[counts.length - 1] = 0;
    return { counts, hist16: bd === 16, top: bd === 16 ? 65535 : 255 };
  }

  // The objects of a level: "White objects on black background" = the pixels ABOVE the level (what the levels of
  // fiji/autothreshold say: setthreshold gives [level + 1, 255]); otherwise the pixels at or below it ([0, level]).
  function objectRange(level, white, top) { return white ? { lower: level + 1, upper: top } : { lower: 0, upper: level }; }

  function validateLevelParams(p) {
    if (p.method !== undefined) checkFijiMethod(p.method);
    for (const k of ['white', 'ignoreBlack', 'ignoreWhite']) if (p[k] !== undefined && typeof p[k] !== 'boolean') throw ijError('IJ_BAD_ARGS', k);
  }

  R.define('autoThresholdLevel', {
    kind: 'compute', version: 1, stack: 'plane', rgb: 'gray', bitDepths: [8, 16], channels: 'one',
    validate(p) { validateLevelParams(p); if (p.method === undefined) throw ijError('IJ_BAD_ARGS', 'method'); },
    scratchBytes: (info) => (info.bitDepth === 16 ? 65536 * 8 * 4 : 4096),
    async run(view, p, roi, io) {
      const c = Number.isInteger(io.channel) ? io.channel : (view.active || 0);
      const h = histogramOf(view, c, roi, io, p);
      await io.tick(0.1, 'op.autoThreshold');
      const level = fijiLevel(h.counts, p.method, h.hist16, () => io.check());
      io.check();
      const o = objectRange(level, p.white !== false, h.top);
      return { level, lower: o.lower, upper: o.upper, bitDepth: view.bitDepth, top: h.top };
    }
  });

  // Auto Threshold's "Use stack histogram" (Fiji): one level from the histogram of every slice of the channel (inside a selection's mask),
  // the same counts the plane op reads summed over the planes; ignore black / white drop the end bins of the sum.
  R.define('autoThresholdStackLevel', {
    kind: 'compute', version: 1, stack: 'whole', rgb: 'gray', bitDepths: [8, 16], channels: 'one',
    validate(p) { validateLevelParams(p); if (p.method === undefined) throw ijError('IJ_BAD_ARGS', 'method'); },
    scratchBytes: (info) => (info.bitDepth === 16 ? 65536 * 8 * 4 : 4096),
    async run(view, p, roi, io) {
      const c = Number.isInteger(io.channel) ? io.channel : (view.active || 0);
      const bd = view.bitDepth;
      if (bd !== 8 && bd !== 16) throw ijError('IJ_THR_32BIT', 'Auto Threshold needs an 8-bit or a 16-bit image');
      const ch = view.channels[c];
      const planes = Array.isArray(ch.planes) && ch.planes.length ? ch.planes : [ch.data];
      const mask = roi && io ? io.roiMask(roi) : null;
      let counts = null;
      for (let k = 0; k < planes.length; k++) {
        const hs = dep('IJThreshold').histogram({ width: view.width, height: view.height, bitDepth: bd, data: planes[k] }, { maskBox: mask, histogram16: bd === 16 });
        if (!counts) counts = Array.from(hs.counts); else for (let i = 0; i < counts.length; i++) counts[i] += hs.counts[i];
        if ((k & 7) === 7) { io.check(); await io.tick(0.1 + 0.8 * (k + 1) / planes.length, 'op.autoThreshold'); }
      }
      if (p.ignoreBlack) counts[0] = 0;
      if (p.ignoreWhite) counts[counts.length - 1] = 0;
      const level = fijiLevel(counts, p.method, bd === 16, () => io.check());
      io.check();
      const top = bd === 16 ? 65535 : 255;
      const o = objectRange(level, p.white !== false, top);
      return { level, lower: o.lower, upper: o.upper, bitDepth: bd, top };
    }
  });

  function validateLevel(p, top) {
    if (!Number.isInteger(p.level) || p.level < -1 || p.level > top) throw ijError('IJ_BAD_ARGS', 'level');
    if (p.white !== undefined && typeof p.white !== 'boolean') throw ijError('IJ_BAD_ARGS', 'white');
  }

  // 8-bit, in place: 255 where the pixel is an object, 0 elsewhere.
  R.define('autoThreshold', {
    kind: 'pixel', version: 1, stack: 'ask', rgb: false, bitDepths: [8], channels: 'one', preview: false,
    validate(p) { validateLevel(p, 255); },
    scratchBytes: () => 0,
    prepare(view, c, p) {
      const level = p.level, white = p.white !== false;
      return {
        apron: { x: 0, y: 0 },
        fn: (src) => {
          const d = src.data, out = new Uint8Array(d.length);
          if (white) for (let i = 0; i < d.length; i++) out[i] = d[i] > level ? 255 : 0;
          else for (let i = 0; i < d.length; i++) out[i] = d[i] <= level ? 255 : 0;
          return out;
        }
      };
    }
  });

  const baseName = (name) => String(name || 'image').replace(/\.[A-Za-z0-9]+$/, '');

  // 16-bit in, 8-bit mask out (Fiji turns the image into the 8-bit mask itself; a document cannot change its depth in place
  // here, so the mask is a new document). A selection restricts the objects to its pixels.
  R.define('autoThresholdMask', {
    kind: 'newdoc', version: 1, stack: 'plane', rgb: false, bitDepths: [16], channels: 'one',
    validate(p) { validateLevel(p, 65535); },
    scratchBytes: (info) => info.width * info.height,
    async run(view, p, roi, io) {
      const W = view.width, H = view.height;
      const c = Number.isInteger(io.channel) ? io.channel : (view.active || 0);
      const white = p.white !== false, level = p.level;
      io.reserve(W * H);
      const d = view.channels[c].data, out = new Uint8Array(W * H);
      if (white) for (let i = 0; i < out.length; i++) out[i] = d[i] > level ? 255 : 0;
      else for (let i = 0; i < out.length; i++) out[i] = d[i] <= level ? 255 : 0;
      const mask = roi ? io.roiMask(roi) : null;
      if (mask) restrictToMask(out, W, H, mask);
      io.check();
      return [{ name: baseName(view.name) + '-mask', width: W, height: H, bitDepth: 8,
        channels: [{ name: view.channels[c].name, color: '#ffffff', data: out }] }];
    }
  });

  // Zero every pixel outside the mask box { x, y, w, h, data }.
  function restrictToMask(out, W, H, m) {
    for (let y = 0; y < H; y++) {
      const inRow = y >= m.y && y < m.y + m.h;
      for (let x = 0; x < W; x++) {
        const inside = inRow && x >= m.x && x < m.x + m.w && m.data[(y - m.y) * m.w + (x - m.x)] !== 0;
        if (!inside) out[y * W + x] = 0;
      }
    }
  }

  // ── Try all: a montage with the result of every method ────────────────────────────────────────────────────

  /** Layout of a montage of `n` panels of an image `w × h` (PLAN-wave3 §10.2: one 8-bit panel per method): ⌈√n⌉ columns, at
   *  most `maxWidth` pixels wide (the panels are scaled by `scale`, nearest neighbour), NO gap between the panels (the montage
   *  stays a 0/255 picture; the page draws the names). `cell(i)` = the top-left corner of panel i. */
  function tryAllLayout(w, h, n, maxWidth) {
    const gap = 0;
    const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
    const limit = maxWidth || 4096;
    const scale = Math.min(1, limit / (cols * w));
    const pw = Math.max(1, Math.floor(w * scale)), ph = Math.max(1, Math.floor(h * scale));
    return {
      cols, rows, pw, ph, gap, scale,
      width: cols * pw, height: rows * ph,
      cell: (i) => ({ x: (i % cols) * pw, y: Math.floor(i / cols) * ph })
    };
  }

  // Panel `i` of the montage ← a w×h 0/255 (or any 8-bit) picture, sampled nearest-neighbour into the panel.
  function paintPanel(montage, L, i, pic, w, h) {
    const o = L.cell(i);
    for (let y = 0; y < L.ph; y++) {
      const sy = Math.min(h - 1, Math.floor((y + 0.5) * h / L.ph));
      const dst = (o.y + y) * L.width + o.x;
      for (let x = 0; x < L.pw; x++) montage[dst + x] = pic[sy * w + Math.min(w - 1, Math.floor((x + 0.5) * w / L.pw))];
    }
  }

  function montageBytes(info, n) {
    const L = tryAllLayout(info.width, info.height, n, 4096);
    return L.width * L.height;
  }

  // The levels Try all draws, when the command has computed them itself (to log them): one integer per method, in
  // FIJI_METHODS order. They are journaled with the parameters, so a replay draws the same montage.
  function validateLevels(levels, top) {
    if (levels === undefined) return;
    if (!Array.isArray(levels) || levels.length !== FIJI_METHODS.length) throw ijError('IJ_BAD_ARGS', 'levels');
    for (const v of levels) if (!Number.isInteger(v) || v < 0 || (top !== undefined && v > top)) throw ijError('IJ_BAD_ARGS', 'levels');
  }

  R.define('autoThresholdTryAll', {
    kind: 'newdoc', version: 1, stack: 'plane', rgb: false, bitDepths: [8, 16], channels: 'one',
    validate(p) { validateLevelParams(p); validateLevels(p.levels, 65535); },
    scratchBytes: (info) => montageBytes(info, FIJI_METHODS.length) + info.width * info.height * 2 + 65536 * 8,
    async run(view, p, roi, io) {
      const W = view.width, H = view.height;
      const c = Number.isInteger(io.channel) ? io.channel : (view.active || 0);
      const white = p.white !== false;
      const L = tryAllLayout(W, H, FIJI_METHODS.length, 4096);
      io.reserve(L.width * L.height + W * H);
      const montage = new Uint8Array(L.width * L.height); // the empty cells of the grid stay 0
      const d = view.channels[c].data, pic = new Uint8Array(W * H);
      let levels = p.levels;
      if (levels) validateLevels(levels, view.bitDepth === 16 ? 65535 : 255);
      else {
        const h = histogramOf(view, c, roi, io, p);
        levels = [];
        for (let m = 0; m < FIJI_METHODS.length; m++) {
          await io.tick(m / FIJI_METHODS.length, 'op.autoThreshold');
          levels.push(fijiLevel(h.counts, FIJI_METHODS[m], h.hist16, () => io.check()));
        }
      }
      for (let m = 0; m < FIJI_METHODS.length; m++) {
        const level = levels[m];
        if (white) for (let i = 0; i < pic.length; i++) pic[i] = d[i] > level ? 255 : 0;
        else for (let i = 0; i < pic.length; i++) pic[i] = d[i] <= level ? 255 : 0;
        paintPanel(montage, L, m, pic, W, H);
        io.check();
      }
      return [{ name: baseName(view.name) + '-AutoThreshold', width: L.width, height: L.height, bitDepth: 8,
        channels: [{ name: view.channels[c].name, color: '#ffffff', data: montage }] }];
    }
  });

  // ── Auto Local Threshold ───────────────────────────────────────────────────────────────────────────────────

  function validateLocal(p) {
    if (LOCAL_METHODS.indexOf(p.method) < 0) throw ijError('IJ_BAD_ARGS', 'method');
    if (!Number.isInteger(p.radius) || p.radius < 1 || p.radius > 1000) throw ijError('IJ_BAD_ARGS', 'radius');
    for (const k of ['parameter1', 'parameter2']) if (p[k] !== undefined && !isNum(p[k])) throw ijError('IJ_BAD_ARGS', k);
    if (p.white !== undefined && typeof p.white !== 'boolean') throw ijError('IJ_BAD_ARGS', 'white');
  }

  // Row-wise prefix sums of the pixels and of their squares, the rows padded by `pad` copies of their end pixels (the
  // out-of-image pixels of RankFilters are the nearest edge pixels): S[y][i] = Σ row[clamp(j)] for j < i − pad.
  function prefixRows(d, w, h, pad, wantSq) {
    const stride = w + 2 * pad + 1;
    const S = new Float64Array(h * stride), Q = wantSq ? new Float64Array(h * stride) : null;
    for (let y = 0; y < h; y++) {
      let s = 0, q = 0;
      const o = y * stride, r = y * w;
      for (let i = 0; i < w + 2 * pad; i++) {
        const v = d[r + (i < pad ? 0 : (i - pad >= w ? w - 1 : i - pad))];
        s += v; if (wantSq) q += v * v;
        S[o + i + 1] = s; if (wantSq) Q[o + i + 1] = q;
      }
    }
    return { S, Q, stride };
  }

  // Sum (and sum of squares) of the pixels of the circular kernel of radius `radius` at every pixel, as two Float64 arrays.
  // The kernel lines are those of RankFilters.makeLineRadii; every term is an integer below 2^53, so the sums are exact.
  function kernelSums(d, w, h, k, wantSq, check) {
    const pad = k.kRadius;
    const { S, Q, stride } = prefixRows(d, w, h, pad, wantSq);
    const sum = new Float64Array(w * h), sq = wantSq ? new Float64Array(w * h) : null;
    for (let y = 0; y < h; y++) {
      if (check) check();
      for (let dy = -pad; dy <= pad; dy++) {
        const yy = y + dy < 0 ? 0 : (y + dy >= h ? h - 1 : y + dy);
        const dx = k.dxs[dy + pad], o = yy * stride, lo = pad - dx, hi = pad + dx + 1;
        for (let x = 0; x < w; x++) {
          sum[y * w + x] += S[o + x + hi] - S[o + x + lo];
          if (wantSq) sq[y * w + x] += Q[o + x + hi] - Q[o + x + lo];
        }
      }
    }
    return { sum, sq };
  }

  /** Local Otsu: the Otsu level (AutoThresholder.Otsu) of the 256-bin histogram of the pixels under an ImageJ OvalRoi
   *  (x − r, y − r, 2r, 2r) around each pixel, clipped to the image (NO edge pixels repeated: the recorded outputs of
   *  Fiji's plugin agree with this on every pixel of the four test images at r = 7 and 15). The oval is IJRoi's own mask,
   *  one span per row; the histogram slides along the row: the pixels leaving and entering each span are removed and added. */
  function localOtsuLevels(d, w, h, radius, io) {
    const T = dep('IJThreshold'), IJRoi = dep('IJRoi');
    const size = 2 * radius;
    const m = IJRoi.mask({ type: 'oval', x: 0, y: 0, w: size, h: size }, size, size);
    const rowsN = m.h, a = new Int32Array(rowsN), b = new Int32Array(rowsN);
    for (let j = 0; j < rowsN; j++) {
      a[j] = -1; b[j] = -2;
      for (let i = 0; i < m.w; i++) if (m.data[j * m.w + i]) { if (a[j] < 0) a[j] = i; b[j] = i; }
    }
    const hist = new Float64Array(256), levelOf = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      hist.fill(0);
      // the span of row j lies on image row y − r + j, columns x − r + a[j] … x − r + b[j]
      for (let j = 0; j < rowsN; j++) {
        const yy = y - radius + j;
        if (yy < 0 || yy >= h || a[j] < 0) continue;
        const x0 = Math.max(0, -radius + a[j]), x1 = Math.min(w - 1, -radius + b[j]);
        for (let xx = x0; xx <= x1; xx++) hist[d[yy * w + xx]]++;
      }
      for (let x = 0; x < w; x++) {
        if (x > 0) {
          for (let j = 0; j < rowsN; j++) {
            const yy = y - radius + j;
            if (yy < 0 || yy >= h || a[j] < 0) continue;
            const out = x - 1 - radius + a[j], inn = x - radius + b[j];
            if (out >= 0 && out < w) hist[d[yy * w + out]]--;
            if (inn >= 0 && inn < w) hist[d[yy * w + inn]]++;
          }
        }
        const lv = T.level(hist, 'Otsu');
        levelOf[y * w + x] = lv < 0 ? 0 : (lv > 255 ? 255 : lv);
      }
      if (io && io.check && (y & 15) === 15) io.check();
    }
    return levelOf;
  }

  /** The 0/255 picture of one local method on an 8-bit image. `white` = objects are the pixels ABOVE the local threshold
   *  (result 255 there), else those at or below it. Parameters 1 and 2 are the plugin's; 0 selects the method's default
   *  (Bernsen: contrast threshold 15; Mean, Median, MidGrey: C = 0; Niblack: k = 0.2, C = 0; Phansalkar: k = 0.25,
   *  r = 0.5; Sauvola: k = 0.5, r = 128). */
  function localThreshold(img, method, radius, par1, par2, white, ctl, range) {
    const IJF = dep('IJFilters');
    const w = img.width, h = img.height, d = img.data;
    const k = IJF.kernelOffsets(radius);
    const n = w * h, out = new Uint8Array(n);
    // Objects are the pixels above the local threshold when `white`, else the others (the complement of "above"): the
    // recorded outputs of the plugin show that with "White objects on black background" off the threshold carries NO C
    // (Parameter 1 of Mean / Median / MidGrey, Parameter 2 of Niblack) — only the parameters that shape the statistic count.
    // UNVERIFIED beyond the cases recorded (|C| < 1: 0.3 and 0.4): the same rule for a larger C is our reading, not a measurement.
    const above = (v, t) => (white ? v > t : v <= t);
    const tick = ctl && ctl.tick ? ctl.tick : null;
    const chk = ctl && typeof ctl.check === 'function' ? ctl.check : null;
    const rankOpts = chk ? { yieldEvery: { fn: () => chk(), rows: 16 } } : undefined; // RankFilters: a cancel check every 16 rows
    switch (method) {
      case 'Mean':
      case 'Niblack':
      case 'Sauvola':
      case 'Phansalkar': {
        const wantSq = method !== 'Mean';
        const { sum, sq } = kernelSums(d, w, h, k, wantSq, chk);
        const N = k.nPixels;
        const kk = par1 !== 0 ? par1 : (method === 'Niblack' ? 0.2 : (method === 'Sauvola' ? 0.5 : 0.25));
        const rr = par2 !== 0 ? par2 : (method === 'Sauvola' ? 128 : 0.5);
        for (let i = 0; i < n; i++) {
          const mean = sum[i] / N;
          let t;
          if (method === 'Mean') t = white ? mean - par1 : mean;
          else {
            let v = (sq[i] - sum[i] * sum[i] / N) / N;
            if (v < 0) v = 0;
            const sd = Math.sqrt(v);
            if (method === 'Niblack') t = mean + kk * sd - (white ? par2 : 0);
            else if (method === 'Sauvola') t = mean * (1.0 + kk * (sd / rr - 1.0));
            else {
              // Phansalkar et al. 2011 on the image normalised to [0, 1]: T = m·(1 + p·e^(−q·m) + k·(s/r − 1)), p = 2, q = 10.
              // The recorded outputs of Fiji's plugin normalise by the image's own range ((v − min)/(max − min), whole image):
              // dividing by 255 instead disagrees on every image that does not span 0..255.
              // KNOWN DEVIATION (measured, fiji/autolocalthreshold): default Parameters 0/0 — 9 / 14 pixels of bigblobs at r15 / r7,
              // 5 / 6 of vessels, 1 of fibres at r7, 0 of blobs — and the recorded k = 0.3, r = 0.4 case with white objects off
              // (5 of bigblobs, 3 of vessels). The pixels lie inside the image (e.g. (39,32) of bigblobs) and their value is within
              // 0.4 grey levels of our threshold.
              // Tried without closing the gap: float32 normalisation / mean / variance, byte-rounded mean or variance, other
              // ranges (255, 256, max, range + 1), other p, q, comparing in the normalised domain, `>=`.
              const lo = range ? range.min : 0, sc = range && range.max > range.min ? range.max - range.min : 255;
              const m = (mean - lo) / sc, s = sd / sc;
              t = lo + sc * (m * (1.0 + 2.0 * Math.exp(-10.0 * m) + kk * (s / rr - 1.0)));
            }
          }
          out[i] = above(d[i], t) ? 255 : 0;
        }
        break;
      }
      case 'Median': {
        const med = IJF.rank(img, radius, 'median', rankOpts).data;
        for (let i = 0; i < n; i++) out[i] = above(d[i], white ? med[i] - par1 : med[i]) ? 255 : 0;
        break;
      }
      case 'Bernsen':
      case 'Contrast':
      case 'MidGrey': {
        const mn = IJF.rank(img, radius, 'min', rankOpts).data, mx = IJF.rank(img, radius, 'max', rankOpts).data;
        const c0 = par1 !== 0 ? par1 : 15;
        for (let i = 0; i < n; i++) {
          const v = d[i];
          let obj;
          if (method === 'Bernsen') {
            // the mid-range is an INTEGER ((max + min) / 2 in int arithmetic): `v >= mid` is the object rule
            const mid = (mn[i] + mx[i]) >> 1;
            const contrast = mx[i] - mn[i];
            obj = contrast < c0 ? (mid >= 128) === white : (v >= mid) === white;
          } else if (method === 'Contrast') obj = white ? (v - mn[i]) >= (mx[i] - v) : (v - mn[i]) < (mx[i] - v);
          else obj = above(v, white ? (mn[i] + mx[i]) / 2.0 - par1 : (mn[i] + mx[i]) / 2.0);
          out[i] = obj ? 255 : 0;
        }
        break;
      }
      case 'Otsu': {
        const lv = localOtsuLevels(d, w, h, radius, ctl);
        for (let i = 0; i < n; i++) out[i] = above(d[i], lv[i]) ? 255 : 0;
        break;
      }
      default: throw ijError('IJ_BAD_ARGS', 'method');
    }
    if (tick) tick(1);
    return out;
  }

  // Phansalkar normalises by the range of the WHOLE channel, which a band's crop cannot know: `resolve` copies it into the
  // params when the request is accepted (so the journal replays the same numbers), `prepare` falls back to ctx.range.
  function rangeOf(p, ctx, c) {
    if (isNum(p.dataMin) && isNum(p.dataMax)) return { min: p.dataMin, max: p.dataMax };
    const r = ctx && ctx.range ? ctx.range(c) : null;
    return r ? { min: r.min, max: r.max } : null;
  }

  R.define('autoLocalThreshold', {
    kind: 'pixel', version: 1, stack: 'ask', rgb: false, bitDepths: [8], channels: 'one', preview: 'region',
    validate(p) { validateLocal(p); for (const k of ['dataMin', 'dataMax']) if (p[k] !== undefined && !isNum(p[k])) throw ijError('IJ_BAD_ARGS', k); },
    resolve(view, p, chans) {
      if (isNum(p.dataMin) && isNum(p.dataMax)) return p;
      const d = view.channels[chans && chans.length ? chans[0] : (view.active || 0)].data;
      let mn = 255, mx = 0;
      for (let i = 0; i < d.length; i++) { const v = d[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      return Object.assign({}, p, { dataMin: mn, dataMax: mx });
    },
    scratchBytes: (info, p) => {
      const rad = dep('IJFilters').rankApron(p && p.radius ? p.radius : 15);
      const stride = info.width + 2 * rad + 1;
      return info.height * stride * 16 + info.width * info.height * 28 + 65536;
    },
    prepare(view, c, p, ctx) {
      const IJF = dep('IJFilters');
      const apron = IJF.rankApron(p.radius);
      return {
        apron: { x: apron, y: apron },
        fn: (src) => localThreshold(src, p.method, p.radius, p.parameter1 || 0, p.parameter2 || 0, p.white !== false, { check: ctx.check }, rangeOf(p, ctx, c))
      };
    }
  });

  // Rows of one band of the Try all of the local methods: the picture is computed band by band (the kernel's reach = the apron
  // above and below, as the pixel operation does), so no image-sized Float64Array exists (rule 4).
  const BAND_PIXELS = 1 << 17;
  const bandRowsOf = (w) => Math.max(16, Math.floor(BAND_PIXELS / Math.max(1, w)));

  R.define('autoLocalThresholdTryAll', {
    kind: 'newdoc', version: 1, stack: 'plane', rgb: false, bitDepths: [8], channels: 'one',
    validate(p) {
      if (!Number.isInteger(p.radius) || p.radius < 1 || p.radius > 1000) throw ijError('IJ_BAD_ARGS', 'radius');
      for (const k of ['parameter1', 'parameter2']) if (p[k] !== undefined && !isNum(p[k])) throw ijError('IJ_BAD_ARGS', k);
      if (p.white !== undefined && typeof p.white !== 'boolean') throw ijError('IJ_BAD_ARGS', 'white');
    },
    scratchBytes: (info, p) => {
      const rad = dep('IJFilters').rankApron(p && p.radius ? p.radius : 15);
      const rows = Math.min(info.height, bandRowsOf(info.width) + 2 * rad);
      return montageBytes(info, LOCAL_METHODS.length) + info.width * info.height * 2 + rows * (info.width + 2 * rad + 1) * 16 + rows * info.width * 28 + 65536;
    },
    async run(view, p, roi, io) {
      const IJF = dep('IJFilters');
      const W = view.width, H = view.height;
      const c = Number.isInteger(io.channel) ? io.channel : (view.active || 0);
      const L = tryAllLayout(W, H, LOCAL_METHODS.length, 4096);
      const apron = IJF.rankApron(p.radius), rows = bandRowsOf(W);
      io.reserve(L.width * L.height + W * H * 2 + Math.min(H, rows + 2 * apron) * W * 28);
      const montage = new Uint8Array(L.width * L.height);
      const d = view.channels[c].data, pic = new Uint8Array(W * H);
      let mn = 255, mx = 0;
      for (let i = 0; i < d.length; i++) { const v = d[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      const range = { min: mn, max: mx };
      const ctl = { check: () => io.check() };
      for (let m = 0; m < LOCAL_METHODS.length; m++) {
        for (let y0 = 0; y0 < H; y0 += rows) {
          await io.tick((m + y0 / H) / LOCAL_METHODS.length, 'op.autoLocalThreshold');
          const y1 = Math.min(H, y0 + rows), c0 = Math.max(0, y0 - apron), c1 = Math.min(H, y1 + apron);
          const crop = { width: W, height: c1 - c0, bitDepth: 8, data: d.subarray(c0 * W, c1 * W) };
          const band = localThreshold(crop, LOCAL_METHODS[m], p.radius, p.parameter1 || 0, p.parameter2 || 0, p.white !== false, ctl, range);
          pic.set(band.subarray((y0 - c0) * W, (y1 - c0) * W), y0 * W);
        }
        paintPanel(montage, L, m, pic, W, H);
        io.check();
      }
      return [{ name: baseName(view.name) + '-AutoLocalThreshold', width: L.width, height: L.height, bitDepth: 8,
        channels: [{ name: view.channels[c].name, color: '#ffffff', data: montage }] }];
    }
  });

  // ── Binary image test (ImageProcessor.isBinary: only the values 0 and 255) ─────────────────────────────────

  function isBinaryData(d) {
    for (let i = 0; i < d.length; i++) { const v = d[i]; if (v !== 0 && v !== 255) return false; }
    return true;
  }

  // Binary Options offers "Do:" only on such an image (Binary.setup returns NO_IMAGE_REQUIRED for any other: no Do:, no Preview).
  R.define('thrIsBinary', {
    kind: 'compute', version: 1, stack: 'plane', rgb: 'gray', bitDepths: [8], channels: 'one', roi: 'ignore', preview: false,
    scratchBytes: () => 4096,
    async run(view, p, roi, io) {
      const c = Number.isInteger(io.channel) ? io.channel : (view.active || 0);
      return { binary: isBinaryData(view.channels[c].data) };
    }
  });

  // ── Binary Median ──────────────────────────────────────────────────────────────────────────────────────────
  // Binary.median (Binary.java:169-173):
  //     ip.resetThreshold();
  //     new RankFilters().rank(ip, medianRadius, RankFilters.MEAN);
  //     ip.threshold(128,255);
  // It is NOT a median: the MEAN of the circular kernel, then "pixels less than 128 or greater than 255 → 0, the others 255".
  R.define('binaryMedian', {
    kind: 'pixel', version: 1, stack: 'ask', rgb: false, bitDepths: [8], channels: 'each', preview: 'reduced',
    validate(p) { if (!isNum(p.radius) || p.radius < 0 || p.radius > 1000) throw ijError('IJ_BAD_ARGS', 'radius'); },
    scratchBytes: (info) => info.width * info.height * 2,
    prepare(view, c, p, ctx) {
      const IJF = dep('IJFilters');
      // Binary.setup (Binary.java:82-84): "if (!((ByteProcessor)imp.getProcessor()).isBinary()) { IJ.error("8-bit binary (0 and 255
      // only) image required."); return DONE; }" — every argument but "options", the median included.
      if (!isBinaryData(view.channels[c].data)) throw ijError('IJ_THR_NOT_BINARY', '8-bit binary (0 and 255 only) image required.');
      const s = (ctx && ctx.scale) || 1;
      const radius = p.radius / s;
      return {
        apron: { x: IJF.rankApron(radius), y: IJF.rankApron(radius) },
        fn: (src) => {
          const m = IJF.rank(src, radius, 'mean').data, out = new Uint8Array(m.length);
          for (let i = 0; i < m.length; i++) out[i] = m[i] < 128 ? 0 : 255;
          return out;
        }
      };
    }
  });

  // ── Process › Binary › Convert to Mask / Make Binary on a stack: ij.plugin.Thresholder.convertStack ("Convert Stack to Binary") ───────────────────
  // Parameters: method + background (the dialog's two lists), calculate ("Calculate threshold for each image"), only ("Only convert current image",
  // an 8-bit stack only), black ("Black background (of binary masks)": off = the result gets an inverting LUT, the pixels are 255 = objects either way),
  // threshold = the { lower, upper } range of the image's own Threshold window in pixel units (Thresholder: "thresholdSet = imp.isThreshold()"), invertedLut,
  // legacy = what a macro does when nothing is set and Calculate is off: Thresholder.autoThreshold, ImageProcessor.setAutoThreshold(ISODATA2), whatever the
  // method says (the dialog of the page applies method and background through updateThreshold instead).
  //   calculate      every slice (every channel) is converted to 8 bits with ITS OWN display range (resetMinAndMax, convertToByte(true)) and thresholded
  //                  there: Default + Default = ImageProcessor.setAutoThreshold(ISODATA2, NO_LUT_UPDATE), else setAutoThreshold(method, background != "Light");
  //   otherwise      the threshold of the current slice (the image's own when it has one) is applied to every slice in pixel units.
  const THR_BACKGROUNDS = ['Default', 'Dark', 'Light'];

  /* ImageProcessor.getAutoThreshold(int[] histogram): the original ImageJ iterative inter-means level. UNLIKE AutoThresholder.IJDefault it zeroes the first
   * and the last bin ("set to zero so erased areas aren't included") before it looks for the range. */
  function ijLegacyLevel(hist) {
    const h = Float64Array.from(hist), maxValue = h.length - 1;
    h[0] = 0; h[maxValue] = 0;
    let min = 0; while (h[min] === 0 && min < maxValue) min++;
    let max = maxValue; while (h[max] === 0 && max > 0) max--;
    if (min >= max) return Math.trunc(h.length / 2);
    let moving = min, result;
    do {
      let sum1 = 0, sum2 = 0, sum3 = 0, sum4 = 0;
      for (let i = min; i <= moving; i++) { sum1 += i * h[i]; sum2 += h[i]; }
      for (let i = moving + 1; i <= max; i++) { sum3 += i * h[i]; sum4 += h[i]; }
      result = (sum1 / sum2 + sum3 / sum4) / 2.0;
      moving++;
    } while ((moving + 1) <= result && moving < max - 1);
    return Math.floor(result + 0.5);
  }

  /* ImageProcessor.setAutoThreshold(int method, int lutUpdate) with ISODATA2 on an 8-bit histogram → { lower, upper } (bytes).
   *   ISODATA2: "if (hmax>(maxCount2*2) && maxCount2!=0) { hmax = (int)(maxCount2*1.5); histogram[stats.mode] = hmax; }" before the level
   *   (ImageProcessor.getAutoThreshold(int[]) = AutoThresholder.IJDefault), the histogram restored, then the SIDE of the objects from the histogram
   *   smoothed by GaussianBlur.blur1Direction(fp, 2.0, 0.01):  maxCount/avg > 1.5 → "(stats.max-mode)>(mode-stats.min)" objects above (lower = level, upper = 255)
   *   else below (0, level);  a flat histogram → above for an inverting LUT, else below. */
  function legacyAutoThreshold(hist, invertedLut) {
    const T = dep('IJThreshold');
    const h = Float64Array.from(hist);
    let mode = 0, maxC = -1;
    for (let i = 0; i < 256; i++) if (h[i] > maxC) { maxC = h[i]; mode = i; }
    let lo = 0; while (lo < 255 && h[lo] === 0) lo++;
    let hi = 255; while (hi > 0 && h[hi] === 0) hi--;
    let maxCount2 = 0;
    for (let i = 0; i < 256; i++) if (h[i] > maxCount2 && i !== mode) maxCount2 = h[i];
    const limited = Float64Array.from(h);
    if (maxC > maxCount2 * 2 && maxCount2 !== 0) limited[mode] = Math.trunc(maxCount2 * 1.5);
    const level = ijLegacyLevel(limited);
    const smooth = dep('IJFilters').gaussian({ width: 256, height: 1, bitDepth: 32, data: Float32Array.from(h) }, 2.0, 0, { accuracy: 0.01 }).data;
    let maxCount = 0, sum = 0, m2 = 0;
    for (let i = 0; i < 256; i++) { const c = smooth[i]; sum += c; if (c > maxCount) { maxCount = c; m2 = i; } }
    const avg = sum / 256.0;
    if (maxCount / avg > 1.5) return (hi - m2) > (m2 - lo) ? { lower: level, upper: 255 } : { lower: 0, upper: level };
    return invertedLut ? { lower: level, upper: 255 } : { lower: 0, upper: level };
  }

  const finiteRange = (d) => {
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < d.length; i++) { const v = d[i]; if (v === v && v >= -3.4028234663852886e38 && v <= 3.4028234663852886e38) { if (v < mn) mn = v; if (v > mx) mx = v; } }
    return mn > mx ? { min: 0, max: 0 } : { min: mn, max: mx };
  };
  const byteHistogram = (b) => { const h = new Float64Array(256); for (let i = 0; i < b.length; i++) h[b[i]]++; return h; };

  function stackMaskPlanes(view, p, io) {
    const W = view.width, H = view.height, bd = view.bitDepth, nC = view.channels.length, NP = view.nZ * view.nT;
    const IJOps = dep('IJOps'), T = dep('IJThreshold');
    const c0 = Number.isInteger(io.channel) ? io.channel : (view.active || 0);
    const pi0 = io.pos ? io.pos.t * view.nZ + io.pos.z : 0;
    if (p.only && bd !== 8) throw ijError('IJ_BAD_TYPE', '8-bit stack required to process a single slice.');
    const dark = p.background !== 'Light';
    const legacyNamed = p.method === 'Default' && p.background === 'Default';
    const toByte = (data, mn, mx) => { const r = IJOps.convert({ width: W, height: H, bitDepth: bd, data }, 8, { min: mn, max: mx, scale: true }); return r && r.data ? r.data : r; };
    const bytesOf = (data) => { if (bd === 8) return data; const r = finiteRange(data); return toByte(data, r.min, r.max); };
    // the {lower, upper} of one 8-bit slice for the method of the dialog. A named method: setAutoThreshold(method, background != "Light", NO_LUT_UPDATE) puts
    // the objects at [level, 255] (dark) or [0, level] (light), the other way round for an inverting LUT (measured on tests/fixtures/ij-stacks/convert: the level
    // itself belongs to the objects on both sides).
    const useLegacy = legacyNamed || (p.legacy && !p.calculate);
    const levelsByte = (b) => {
      if (useLegacy) return legacyAutoThreshold(byteHistogram(b), !!p.invertedLut);
      const level = T.levels({ width: W, height: H, bitDepth: 8, data: b }, p.method, { dark, invertedLut: !!p.invertedLut }).level;
      return dark !== !!p.invertedLut ? { lower: level, upper: 255 } : { lower: 0, upper: level };
    };
    // a threshold in pixel units for every slice (not calculated per slice): the image's own, else the current slice's
    let fixed = null;
    if (!p.calculate) {
      if (p.threshold && isNum(p.threshold.lower) && isNum(p.threshold.upper)) fixed = { lower: p.threshold.lower, upper: p.threshold.upper };
      else {
        const cur = view.channels[c0].planes[pi0];
        const l = levelsByte(bytesOf(cur));
        if (bd === 8) fixed = { lower: l.lower, upper: l.upper };
        else {
          // setAutoThreshold on a 16 / 32-bit slice: the level of its 8-bit image, scaled back: "lower = min + (lower/255.0)*(max-min)"
          const r = finiteRange(cur);
          fixed = r.max > r.min ? { lower: r.min + (l.lower / 255.0) * (r.max - r.min), upper: r.min + (l.upper / 255.0) * (r.max - r.min) } : { lower: r.min, upper: r.min };
        }
      }
    }
    const out = view.channels.map(() => new Array(NP));
    const maskOf = (data, lo, hi) => { const m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) { const v = data[i]; if (v >= lo && v <= hi) m[i] = 255; } return m; };
    for (let c = 0; c < nC; c++) {
      const planes = view.channels[c].planes;
      for (let pi = 0; pi < NP; pi++) {
        io.check();
        if (p.only && !(c === c0 && pi === pi0)) { out[c][pi] = planes[pi]; continue; }   // the other slices keep their pixels
        if (p.calculate) { const b = bytesOf(planes[pi]); const l = levelsByte(b); out[c][pi] = maskOf(b, l.lower, l.upper); }
        else out[c][pi] = maskOf(planes[pi], fixed.lower, fixed.upper);
      }
    }
    return out;
  }

  const MASK_PARAMS = (p) => {
    if (!p || typeof p !== 'object') throw ijError('IJ_BAD_ARGS', 'params');
    if (p.method !== undefined && dep('IJThreshold').methods().indexOf(p.method) < 0) throw ijError('IJ_BAD_ARGS', 'method');
    if (p.background !== undefined && THR_BACKGROUNDS.indexOf(p.background) < 0) throw ijError('IJ_BAD_ARGS', 'background');
    for (const k of ['calculate', 'only', 'black', 'legacy', 'invertedLut']) if (p[k] !== undefined && typeof p[k] !== 'boolean') throw ijError('IJ_BAD_ARGS', k);
    if (p.threshold !== undefined && p.threshold !== null && !(isNum(p.threshold.lower) && isNum(p.threshold.upper))) throw ijError('IJ_BAD_ARGS', 'threshold');
  };
  const maskDefaults = (p) => Object.assign({ method: 'Default', background: 'Default' }, p);
  // The display state the conversion reads (an inverting LUT) is not journaled: copied into the params when the step is accepted.
  const maskResolve = (view, params, chans) => {
    if (params.invertedLut !== undefined) return params;
    const ch = view.channels[view.active || 0];
    return Object.assign({}, params, { invertedLut: !!(ch && ch.display && ch.display.invert) });
  };
  const maskChannels = (view, p, planes) => view.channels.map((ch, c) => ({
    name: ch.name, color: ch.color, planes: planes[c], display: { min: 0, max: 255, lut: ch.display ? ch.display.lut : null, invert: p.black === false }
  }));

  // In place (undo step): the stack becomes an 8-bit 0 / 255 stack.
  R.define('stackToMask', {
    kind: 'size', version: 1, stack: 'whole', rgb: false, channels: 'one', roi: 'ignore',
    validate: MASK_PARAMS,
    resolve: maskResolve,
    scratchBytes: (info) => info.width * info.height * (info.channels || 1) * (info.nSlices || 1) + 4 * info.width * info.height,
    async run(view, params, roi, io) {
      const p = maskDefaults(params);
      io.reserve(view.width * view.height * view.channels.length * view.nZ * view.nT);
      const planes = stackMaskPlanes(view, p, io);
      return { width: view.width, height: view.height, bitDepth: 8, nZ: view.nZ, nT: view.nT, hyperstack: view.hyperstack, channels: maskChannels(view, p, planes) };
    }
  });
  // "Create new stack": a new document MASK_<title>, the source untouched.
  R.define('stackToMaskNew', {
    kind: 'newdoc', version: 1, stack: 'whole', rgb: false, channels: 'one', roi: 'ignore',
    validate: MASK_PARAMS,
    resolve: maskResolve,
    scratchBytes: (info) => info.width * info.height * (info.channels || 1) * (info.nSlices || 1) + 4 * info.width * info.height,
    async run(view, params, roi, io) {
      const p = maskDefaults(params);
      io.reserve(view.width * view.height * view.channels.length * view.nZ * view.nT);
      const planes = stackMaskPlanes(view, p, io);
      return [{ name: 'MASK_' + view.name, width: view.width, height: view.height, bitDepth: 8, nZ: view.nZ, nT: view.nT, hyperstack: view.hyperstack,
        calibration: view.calibration ? Object.assign({}, view.calibration) : view.calibration, channels: maskChannels(view, p, planes) }];
    }
  });

  // ── Image › Adjust › Color Threshold (PF-adjust): ij.plugin.frame.ColorThresholder ─────────────────────────────────────────────────────
  // Spaces 0 HSB, 1 RGB, 2 Lab, 3 YUV; every band is a byte plane (ColorProcessor.getHSB / getRGB, ColorThresholder.getLab / getYUV).
  const CT_SPACES = ['HSB', 'RGB', 'Lab', 'YUV'];
  const f32 = Math.fround;
  const trunc = (d) => (d !== d ? 0 : d < 0 ? Math.ceil(d) : Math.floor(d));
  const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  /** java.awt.Color.RGBtoHSB, every step a float. */
  function ctHsb(r, g, b, out) {
    let cmax = r > g ? r : g; if (b > cmax) cmax = b;
    let cmin = r < g ? r : g; if (b < cmin) cmin = b;
    const brightness = f32(cmax / 255.0);
    const saturation = cmax !== 0 ? f32(f32(cmax - cmin) / f32(cmax)) : 0;
    let hue = 0;
    if (saturation !== 0) {
      const rc = f32(f32(cmax - r) / f32(cmax - cmin)), gc = f32(f32(cmax - g) / f32(cmax - cmin)), bc = f32(f32(cmax - b) / f32(cmax - cmin));
      if (r === cmax) hue = f32(bc - gc);
      else if (g === cmax) hue = f32(f32(2.0 + rc) - bc);
      else hue = f32(f32(4.0 + gc) - rc);
      hue = f32(hue / 6.0);
      if (hue < 0) hue = f32(hue + 1.0);
    }
    out[0] = hue; out[1] = saturation; out[2] = brightness;
  }
  /** ColorSpaceConverter.RGBtoLAB (D65, sRGB) in doubles, then ColorThresholder.getLab's byte coding. */
  function ctLab(r8, g8, b8, out) {
    const lin = (v) => { const x = v / 255.0; return (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)) * 100.0; };
    const r = lin(r8), g = lin(g8), b = lin(b8);
    const X = r * 0.4124 + g * 0.3576 + b * 0.1805, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = r * 0.0193 + g * 0.1192 + b * 0.9505;
    const fx = (t) => (t > 0.008856 ? Math.pow(t, 1.0 / 3.0) : 7.787 * t + 16.0 / 116.0);
    const x = fx(X / 95.0429), y = fx(Y / 100.0), z = fx(Z / 108.8900);
    const L = 116.0 * y - 16.0, a = 500.0 * (x - y), bb = 200.0 * (y - z);
    out[0] = clamp255(trunc(L * 2.55));
    out[1] = clamp255(trunc(Math.floor((1.0625 * a + 128) + 0.5)));
    out[2] = clamp255(trunc(Math.floor((1.0625 * bb + 128) + 0.5)));
  }
  function ctYuv(r, g, b, out) {
    const yf = 0.299 * r + 0.587 * g + 0.114 * b;
    out[0] = trunc(Math.floor(yf + 0.5)) & 255;
    out[1] = (128 + trunc(Math.floor((0.493 * (b - yf)) + 0.5))) & 255;
    out[2] = (128 + trunc(Math.floor((0.877 * (r - yf)) + 0.5))) & 255;
  }
  /** The three byte bands of a colour space for pixels [i0, i1) given by index list `idx` (or all). */
  function ctBandsAt(space, R8, G8, B8, i, o3, hsb) {
    if (space === 1) { o3[0] = R8[i]; o3[1] = G8[i]; o3[2] = B8[i]; return; }
    if (space === 0) { ctHsb(R8[i], G8[i], B8[i], hsb); o3[0] = trunc(hsb[0] * 255.0) & 255; o3[1] = trunc(hsb[1] * 255.0) & 255; o3[2] = trunc(hsb[2] * 255.0) & 255; return; }
    if (space === 2) { ctLab(R8[i], G8[i], B8[i], o3); return; }
    ctYuv(R8[i], G8[i], B8[i], o3);
  }
  function ctBands(space, R8, G8, B8, n) {
    const h = new Uint8Array(n), s = new Uint8Array(n), b = new Uint8Array(n), o3 = [0, 0, 0], hsb = [0, 0, 0];
    for (let i = 0; i < n; i++) { ctBandsAt(space, R8, G8, B8, i, o3, hsb); h[i] = o3[0]; s[i] = o3[1]; b[i] = o3[2]; }
    return [h, s, b];
  }
  function ctHistograms(bands) {
    return bands.map((a) => { const c = new Array(256).fill(0); for (let i = 0; i < a.length; i++) c[a[i]]++; return c; });
  }
  /** autoSetThreshold(): HSB sets the brightness band, RGB all three, Lab and YUV the first. `ranges` = [minH,maxH,minS,maxS,minB,maxB] (the others are kept). */
  function ctAutoRanges(space, method, dark, hists, ranges) {
    const out = ranges.slice();
    const T = dep('IJThreshold');
    const set = (band, counts) => {
      const t = T.level(counts, method);
      out[band * 2] = dark ? t + 1 : 0;
      out[band * 2 + 1] = dark ? 255 : t;
    };
    if (space === 0) set(2, hists[2]);
    else if (space === 1) { set(0, hists[0]); set(1, hists[1]); set(2, hists[2]); }
    else set(0, hists[0]);
    return out;
  }
  /** ColorThresholder.apply: the mask (255 = filtered) of the band ranges. A band that passes rejects what is outside it, one that stops what is inside. */
  function ctKeep(v, min, max, pass) { return pass ? v < min || v > max : v >= min && v <= max; }
  function ctMaskAt(bands, i, ranges, pass) {
    const h = bands[0][i], s = bands[1][i], b = bands[2][i];
    return (ctKeep(h, ranges[0], ranges[1], pass[0]) || ctKeep(s, ranges[2], ranges[3], pass[1]) || ctKeep(b, ranges[4], ranges[5], pass[2])) ? 0 : 255;
  }
  /** ColorThresholder.sample(): the ranges of the pixels of a selection (pixel index list). Returns the new ranges and the Hue pass state. */
  function ctSample(space, R8, G8, B8, idx, ranges, pass) {
    const n = idx.length, o3 = [0, 0, 0], hsb = [0, 0, 0], bin = new Int32Array(256);
    let imin = [256, 256, 256], imax = [-1, -1, -1];
    for (let k = 0; k < n; k++) {
      ctBandsAt(space, R8, G8, B8, idx[k], o3, hsb);
      bin[o3[0]] = 1;
      for (let j = 0; j < 3; j++) { if (o3[j] > imax[j]) imax[j] = o3[j]; if (o3[j] < imin[j]) imin[j] = o3[j]; }
    }
    const outPass = pass.slice();
    if (space === 0) {
      let gap = 0, maxgap = 0, maxgapst = -1, maxgapen = -1, gapst = 0, low = 0, high = 0;
      if (bin[0] === 0) { gapst = 0; gap = 1; }
      for (let i = 1; i < 256; i++) {
        if (bin[i] === 0) {
          if (bin[i - 1] > 0) { gap = 1; gapst = i; } else gap++;
          if (gap > maxgap) { maxgap = gap; maxgapst = gapst; maxgapen = i; }
        }
      }
      for (let i = 0; i < 256; i++) if (bin[i] > 0) { low = i; break; }
      for (let i = 255; i >= 0; i--) if (bin[i] > 0) { high = i; break; }
      if (high - low < maxgap) { outPass[0] = true; imin[0] = low; imax[0] = high; } else { outPass[0] = false; imin[0] = maxgapst; imax[0] = maxgapen; }
    } else outPass[0] = true;
    // adjustMinX / adjustMaxX one after the other, each pushing the other end along
    const r = ranges.slice();
    for (let band = 0; band < 3; band++) {
      r[band * 2] = imin[band]; if (r[band * 2 + 1] < r[band * 2]) r[band * 2 + 1] = r[band * 2];
      r[band * 2 + 1] = imax[band]; if (r[band * 2] > r[band * 2 + 1]) r[band * 2] = r[band * 2 + 1];
    }
    return { ranges: r, pass: outPass };
  }
  /** The text of the Macro button (ColorThresholder.generateMacro), one string per Recorder.recordString. */
  function ctMacro(space, ranges, pass, version) {
    const L = [];
    L.push('// Color Thresholder ' + version + '\n', '// Autogenerated macro, single images only!\n', 'min=newArray(3);\n', 'max=newArray(3);\n', 'filter=newArray(3);\n', 'a=getTitle();\n');
    if (space === 0) {
      L.push('run("HSB Stack");\n', 'run("Convert Stack to Images");\n', 'selectWindow("Hue");\n', 'rename("0");\n', 'selectWindow("Saturation");\n', 'rename("1");\n', 'selectWindow("Brightness");\n', 'rename("2");\n');
    } else {
      if (space === 2) L.push('call("ij.plugin.frame.ColorThresholder.RGBtoLab");\n');
      if (space === 3) L.push('call("ij.plugin.frame.ColorThresholder.RGBtoYUV");\n');
      L.push('run("RGB Stack");\n', 'run("Convert Stack to Images");\n', 'selectWindow("Red");\n', 'rename("0");\n', 'selectWindow("Green");\n', 'rename("1");\n', 'selectWindow("Blue");\n', 'rename("2");\n');
    }
    for (let k = 0; k < 3; k++) L.push('min[' + k + ']=' + ranges[k * 2] + ';\n', 'max[' + k + ']=' + ranges[k * 2 + 1] + ';\n', 'filter[' + k + ']="' + (pass[k] ? 'pass' : 'stop') + '";\n');
    L.push('for (i=0;i<3;i++){\n', '  selectWindow(""+i);\n', '  setThreshold(min[i], max[i]);\n', '  run("Convert to Mask");\n', '  if (filter[i]=="stop")  run("Invert");\n', '}\n',
      'imageCalculator("AND create", "0","1");\n', 'imageCalculator("AND create", "Result of 0","2");\n', 'for (i=0;i<3;i++){\n', '  selectWindow(""+i);\n', '  close();\n', '}\n',
      'selectWindow("Result of 0");\n', 'close();\n', 'selectWindow("Result of Result of 0");\n', 'rename(a);\n', '// Colour Thresholding-------------\n');
    return L.join('');
  }
  const CT_COLORS = [[255, 0, 0], [255, 255, 255], [0, 0, 0], [0, 0, 0]];   // Red, White, Black, B&W
  function ctValidate(p) {
    if (!p || !Number.isInteger(p.space) || p.space < 0 || p.space > 3) throw ijError('IJ_BAD_ARGS', 'space');
    if (!Array.isArray(p.ranges) || p.ranges.length !== 6 || p.ranges.some((v) => !Number.isInteger(v) || v < 0 || v > 255)) throw ijError('IJ_BAD_ARGS', 'ranges');
    if (!Array.isArray(p.pass) || p.pass.length !== 3) throw ijError('IJ_BAD_ARGS', 'pass');
  }
  function ctRgbView(view) {
    if (!view.rgb || !view.channels || view.channels.length < 3) throw ijError('IJ_BAD_TYPE', 'RGB image expected');
    return [view.channels[0].data, view.channels[1].data, view.channels[2].data];
  }
  // The filtered picture: ColorThresholder.apply on one colour plane (Red, White, Black fill the mask with the colour; B&W paints both sides).
  R.define('colorThreshold', {
    kind: 'pixel', version: 1, stack: 'ask', rgb: 'each', bitDepths: [8], roi: 'ignore', preview: 'region',
    validate(p) { ctValidate(p); if (!Number.isInteger(p.mode) || p.mode < 0 || p.mode > 3) throw ijError('IJ_BAD_ARGS', 'mode'); },
    prepare(view, c, p) {
      const [R8, G8, B8] = ctRgbView(view);
      const W = view.width, H = view.height;
      const color = CT_COLORS[p.mode][c], bw = p.mode === 3;
      // Prefs.blackBackground: the filtered pixels are white on black, else black on white
      const fg = p.blackBackground ? 255 : 0, bg = p.blackBackground ? 0 : 255;
      const src = [R8, G8, B8][c];
      return {
        apron: { x: W, y: H },
        region(full, rect) {
          const o = new Uint8Array(rect.w * rect.h), o3 = [0, 0, 0], hsb = [0, 0, 0], one = [[0], [0], [0]];
          for (let y = 0; y < rect.h; y++) for (let x = 0; x < rect.w; x++) {
            const i = (rect.y + y) * W + rect.x + x;
            ctBandsAt(p.space, R8, G8, B8, i, o3, hsb);
            one[0][0] = o3[0]; one[1][0] = o3[1]; one[2][0] = o3[2];
            const hit = ctMaskAt(one, 0, p.ranges, p.pass) !== 0;
            o[y * rect.w + x] = bw ? (hit ? fg : bg) : (hit ? color : src[i]);
          }
          return o;
        }
      };
    }
  });
  // The window's numbers: the histograms of the bands, the automatic ranges of a method, the ranges of a selection (Sample), the mask (Select).
  R.define('colorThresholdAnalyze', {
    kind: 'compute', version: 1, stack: 'plane', rgb: 'whole', bitDepths: [8], channels: 'one',
    validate(p) {
      if (!p || !Number.isInteger(p.space) || p.space < 0 || p.space > 3) throw ijError('IJ_BAD_ARGS', 'space');
      if (p.method !== undefined && dep('IJThreshold').methods().indexOf(p.method) < 0) throw ijError('IJ_BAD_ARGS', 'method');
    },
    scratchBytes: (info) => info.width * info.height * 4,
    async run(view, p, roi, io) {
      const [R8, G8, B8] = ctRgbView(view);
      const n = view.width * view.height;
      const bands = ctBands(p.space, R8, G8, B8, n);
      const hists = ctHistograms(bands);
      const out = { hists };
      let ranges = Array.isArray(p.ranges) && p.ranges.length === 6 ? p.ranges.slice() : [0, 255, 0, 255, 0, 255];
      const pass = Array.isArray(p.pass) && p.pass.length === 3 ? p.pass.slice() : [true, true, true];
      if (p.method) { ranges = ctAutoRanges(p.space, p.method, p.dark !== false, hists, ranges); out.ranges = ranges; }
      if (p.sample) {
        const m = roi ? io.roiMask(roi) : null;
        if (!roi) throw ijError('IJ_NEEDS_ROI', 'selection required');
        const idx = [];
        const W = view.width;
        if (!m || !m.data) { for (let y = roi.y; y < roi.y + roi.h; y++) for (let x = roi.x; x < roi.x + roi.w; x++) idx.push(y * W + x); }
        else for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) idx.push((m.y + y) * W + m.x + x);
        const s = ctSample(p.space, R8, G8, B8, idx, ranges, pass);
        out.ranges = s.ranges; out.pass = s.pass;
      }
      if (p.mask) {
        const rr = out.ranges || ranges;
        const mask = new Uint8Array(n);
        for (let i = 0; i < n; i++) mask[i] = ctMaskAt(bands, i, rr, pass);
        out.mask = mask;
      }
      return out;
    }
  });
  root.IJColorThr = { CT_SPACES, ctHsb, ctLab, ctYuv, ctBands, ctHistograms, ctAutoRanges, ctMaskAt, ctSample, ctMacro };

  root.IJThr = { isBinaryData, FIJI_METHODS, LOCAL_METHODS, fijiLevel, tryAllLayout, localThreshold, objectRange, legacyAutoThreshold };
})(typeof self !== 'undefined' ? self : globalThis);
