/* ij-proc-ana.js — package P-ana (wave 3): measurements, Analyze Particles outputs, Histogram, Plot Profile, the table
 * helpers of the Results window.
 *
 * Classic script, page AND worker (ij-worker.js loads it in its own try/catch: a failure here disables the package's
 * commands, the engine keeps answering with the wave-2 code). Pure: no DOM, no engine globals. Attaches `IJAna` to `self`
 * and registers one operation with IJOpRegistry:
 *
 *   particleImage   newdoc   the "Show:" image of Analyze Particles (Outlines, Bare Outlines, Ellipses, Masks, Count Masks)
 *                            ij.plugin.filter.ParticleAnalyzer.drawParticle / showResults
 *
 *   IJAna.d2s(n, places)                         ij.measure.ResultsTable.d2s (Java DecimalFormat, HALF_EVEN)
 *   IJAna.cellString(v, precision)               ResultsTable.getValueAsString for a numeric cell
 *   IJAna.parseRange(text) → { a, b } | null     ParticleAnalyzer.showDialog: Tools.split(text, " -") + Tools.parseDouble
 *   IJAna.particleSettings(sizeText, circText, unitSquared) → { minSize, maxSize, minCirc, maxCirc }   (pixels)
 *   IJAna.sizeText(minPx, maxPx, unitSquared) → "min-max"
 *   IJAna.profile(img, roi, o) → { values, step }   ProfilePlot.getProfile (line, segmented line, rectangle)
 *   IJAna.histogramStats(img, mask, o) → { n, mean, stdDev, min, max, dmode, maxCount, histMin, histMax, binSize }
 *   IJAna.drawEllipse(out, w, h, fit, value)      ij.process.EllipseFitter.drawEllipse
 *   IJAna.invertY(row, height, ph)               ij.measure.Calibration.getY(y, imageHeight)
 *   IJAna.sortOrder(rows, key, nanEmpty) → [index]   ResultsTable.sort(column) (stable, Double.compare)
 *   IJAna.rankMatches(words, name, path) → boolean   ij.plugin.CommandFinder.populateList
 *
 * Reference: ImageJ 1.54p (public domain). Every port cites `Class.method` and quotes the lines that settle a trap.
 */
(function (root) {
  'use strict';

  const fr = Math.fround;
  const jround = (v) => Math.floor(v + 0.5);                    // java.lang.Math.round(double)
  const jint = (v) => (v < 0 ? Math.ceil(v) : Math.floor(v));   // (int) cast of a double (saturation is not needed here)
  function fail(code, msg) { const e = new Error(msg || code); e.code = code; return e; }

  // ================================================================================================
  // ResultsTable number formatting
  // ================================================================================================

  /* Exact decimal digits of |x| rounded to `places` fractional digits with the rounding mode of the Java DecimalFormat of
   * ResultsTable.d2s: HALF_EVEN for 1..9 places, HALF_UP for 0 (`df[0].setRoundingMode(RoundingMode.HALF_UP)`).
   * Number.prototype.toFixed rounds an exact tie up, so the ties are detected on the exact expansion
   * (toFixed(places + 25) is exact for every double whose decimal tie has at most places + 1 digits). */
  function fixedAbs(a, places) {
    if (places > 0) {
      const wide = a.toFixed(Math.min(100, places + 25));
      const dot = wide.indexOf('.');
      if (/^50*$/.test(wide.slice(dot + 1 + places))) {
        const keep = wide.slice(0, dot + 1 + places);
        // an exact tie: the even neighbour (truncated when the kept digit is even; toFixed rounds a tie up, which is the even one otherwise)
        return (keep.charCodeAt(keep.length - 1) - 48) % 2 === 0 ? keep : a.toFixed(places);
      }
    }
    return a.toFixed(places);
  }

  /** ij.measure.ResultsTable.d2s(double n, int decimalPlaces). */
  function d2s(n, places) {
    if (n !== n) return 'NaN';
    if (n === Infinity) return 'Infinity';
    if (n === -Infinity) return '-Infinity';
    if (n === 3.4028234663852886e38) return '3.4e38';   // "n==Float.MAX_VALUE // divide by 0 in FloatProcessor"
    const np = n < 0 ? -n : n;
    if ((np !== 0 && np < 1.0 / Math.pow(10, places)) || np > 999999999999 || places < 0) {
      let dp;
      if (places < 0) { dp = -places; if (dp > 9) dp = 9; } else dp = 3;
      // new DecimalFormat("0.000E0"): the exponent has no sign for a positive one and no padding
      return n.toExponential(dp).replace('e', 'E').replace('E+', 'E');
    }
    if (places < 0) places = 0;
    if (places > 9) places = 9;
    // DecimalFormat keeps the sign of a negative number that rounds to zero ("-0", "-0.000")
    return (n < 0 || Object.is(n, -0) ? '-' : '') + fixedAbs(np, places);
  }

  /* IJ.d2s(x, significantDigits, maxDigits) (IJ.java:1038-1050). */
  function d2sSig(x, significantDigits, maxDigits) {
    if (x !== x || !isFinite(x)) return d2s(x, 0);
    const log10 = Math.log10(Math.abs(x));
    const roundErrorAtMax = 0.223 * Math.pow(10, -maxDigits);
    const magnitude = Math.ceil(log10 + roundErrorAtMax);
    let decimals = x === 0 ? 0 : maxDigits - magnitude;
    if (decimals < 0 || magnitude < significantDigits + 1 - maxDigits) return d2s(x, -significantDigits);   // exp notation for large and small numbers
    if (decimals > significantDigits) decimals = Math.max(significantDigits, decimals - maxDigits + significantDigits);
    return d2s(x, decimals);
  }
  /* HistogramPlot.d2s(double d): "if ((int)d==d) return IJ.d2s(d, 0); else return IJ.d2s(d, 3, 8);" (HistogramPlot.java:344-349) — the Mean, StdDev,
   * Min, Max, Mode, Bins and Bin Width of the histogram window. */
  function histNumber(d) {
    if (d !== d) return 'NaN';
    return Math.abs(d) < 2147483648 && jint(d) === d ? d2s(d, 0) : d2sSig(d, 3, 8);
  }

  /** ResultsTable.getValueAsString: "(int)n==n && precision>=0 ? d2s(n, 0) : d2s(n, precision)". */
  function cellString(v, precision) {
    if (typeof v !== 'number') return v === undefined || v === null ? '' : String(v);
    if (v !== v) return 'NaN';
    if (jint(v) === v && precision >= 0 && Math.abs(v) < 2147483648) return d2s(v, 0);
    return d2s(v, precision);
  }

  // ================================================================================================
  // Analyze Particles dialog
  // ================================================================================================

  /* Tools.parseDouble(s, NaN): Double.parseDouble or NaN. */
  function parseDouble(s) {
    const t = String(s).trim();
    if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[dDfF]?$/.test(t)) return Number(t.replace(/[dDfF]$/, ''));
    if (/^[+-]?Infinity$/.test(t)) return t[0] === '-' ? -Infinity : Infinity;
    return NaN;
  }

  /** `Tools.split(str, " -")` then the two numbers: { a, b } with NaN for a missing / unreadable one; null for a text without a token. */
  function parseRange(text) {
    const tokens = String(text === undefined || text === null ? '' : text).split(/[ -]+/).filter((t) => t.length > 0);
    return { a: tokens.length >= 1 ? parseDouble(tokens[0]) : 0.0, b: tokens.length === 2 ? parseDouble(tokens[1]) : NaN, tokens: tokens.length };
  }

  /* ParticleAnalyzer.showDialog:
   *   "minSize = Double.isNaN(mins)?DEFAULT_MIN_SIZE:mins/unitSquared; maxSize = Double.isNaN(maxs)?DEFAULT_MAX_SIZE:maxs/unitSquared;
   *    if (minSize<DEFAULT_MIN_SIZE) minSize = DEFAULT_MIN_SIZE; if (maxSize<minSize) maxSize = DEFAULT_MAX_SIZE;"
   *   "minCircularity = Double.isNaN(minc)?0.0:minc; maxCircularity = Double.isNaN(maxc)?1.0:maxc;
   *    if (minCircularity<0.0) minCircularity = 0.0; if (minCircularity>maxCircularity && maxCircularity==1.0) minCircularity = 0.0;
   *    if (minCircularity>maxCircularity) minCircularity = maxCircularity; if (maxCircularity<minCircularity) maxCircularity = minCircularity;
   *    if (minCircularity==1.0 && maxCircularity==1.0) minCircularity = 0.0;" */
  function particleSettings(sizeText, circText, unitSquared) {
    const us = unitSquared > 0 ? unitSquared : 1;
    const s = parseRange(sizeText);
    let minSize = s.a !== s.a ? 0.0 : s.a / us;
    let maxSize = s.b !== s.b ? Infinity : s.b / us;
    if (minSize < 0.0) minSize = 0.0;
    if (maxSize < minSize) maxSize = Infinity;
    const c = parseRange(circText);
    let minCirc = c.a !== c.a ? 0.0 : c.a;
    let maxCirc = c.b !== c.b ? 1.0 : c.b;
    if (minCirc < 0.0) minCirc = 0.0;
    if (minCirc > maxCirc && maxCirc === 1.0) minCirc = 0.0;
    if (minCirc > maxCirc) minCirc = maxCirc;
    if (maxCirc < minCirc) maxCirc = minCirc;
    if (minCirc === 1.0 && maxCirc === 1.0) minCirc = 0.0;
    return { minSize, maxSize, minCirc, maxCirc };
  }

  /* The text the dialog shows for the stored limits (ParticleAnalyzer.showDialog): "places = 0; if ((int)cmin!=cmin) places = 2;
   * ... cmax != DEFAULT_MAX_SIZE ... minStr = ResultsTable.d2s(cmin,places); if (minStr.indexOf("-")!=-1) { for (int i=places; i<=6; i++) {
   * minStr = ResultsTable.d2s(cmin, i); if (minStr.indexOf("-")==-1) break; } }". */
  function sizeText(minPx, maxPx, unitSquared) {
    const us = unitSquared > 0 ? unitSquared : 1;
    const cmin = minPx * us, cmax = maxPx * us;
    let places = 0;
    if (jint(cmin) !== cmin) places = 2;
    if (jint(cmax) !== cmax && cmax !== Infinity) places = 2;
    const str = (v) => {
      let s = d2s(v, places);
      if (s.indexOf('-') !== -1) for (let i = places; i <= 6; i++) { s = d2s(v, i); if (s.indexOf('-') === -1) break; }
      return s;
    };
    return str(cmin) + '-' + str(cmax);
  }
  const circText = (a, b) => d2s(a, 2) + '-' + d2s(b, 2);

  // ================================================================================================
  // Calibration.getY — Set Measurements › Invert Y coordinates
  // ================================================================================================

  /* Calibration.getY(double y, int imageHeight): "if (invertY || (Analyzer.getMeasurements()&Measurements.INVERT_Y)!=0) {
   * if (yOrigin!=0.0) return (yOrigin-y)*pixelHeight; else return (imageHeight-y-1)*pixelHeight; }". ImageJ reaches it for the
   * centroid (ImageStatistics.getCentroid: yCentroid = cal.getY(yCentroid, height), yCentroid the pixel coordinate + 0.5), the centre
   * of mass (…Statistics.calculateMoments), the bounding rectangle's Y (ImageStatistics.setup: roiY = cal.getY(ry, height)), the centre of a
   * line, the rectangle of a line and the Y of a point (Analyzer.measureLength / measurePoint). FeretY is taken from Roi.getFeretValues and is
   * NOT inverted. A calibrated value v = y_px · ph becomes (height − 1) · ph − v. */
  const INVERT_Y_KEYS = ['yCentroid', 'yCenterOfMass', 'by'];
  function invertY(row, height, ph, keys) {
    const k = keys || INVERT_Y_KEYS;
    const top = (height - 1) * ph;
    for (const key of k) if (typeof row[key] === 'number' && row[key] === row[key]) row[key] = top - row[key];
    return row;
  }

  // ================================================================================================
  // Results table helpers
  // ================================================================================================

  /* ResultsTable.sort(column): "Arrays.sort(ces)" on ComparableEntry { dValue, index }: Double.compare order (NaN last, -0.0 < 0.0), ties keep the
   * input order (Arrays.sort of objects is a stable merge sort). A cell with no value is 0, or NaN when "NaN empty cells" is set. */
  function sortOrder(rows, key, nanEmpty) {
    const val = (r) => { const v = r[key]; return typeof v === 'number' ? v : (nanEmpty ? NaN : 0); };
    const idx = rows.map((r, i) => i);
    const cmp = (x, y) => {
      if (x < y) return -1;
      if (x > y) return 1;
      if (x === y) { if (x === 0) { const nx = Object.is(x, -0), ny = Object.is(y, -0); return nx === ny ? 0 : (nx ? -1 : 1); } return 0; }
      const nx = x !== x, ny = y !== y;
      return nx === ny ? 0 : (nx ? 1 : -1);
    };
    const keyed = idx.map((i) => ({ i, v: val(rows[i]) }));
    keyed.sort((a, b) => cmp(a.v, b.v) || a.i - b.i);
    return keyed.map((e) => e.i);
  }

  /* CommandFinder.populateList: "String[] words = matchingSubstring.toLowerCase().split("\\s+"); ... every word must be contained in the command name
   * or in its menu path (both lower-cased)". */
  function rankMatches(words, name, path) {
    const n = String(name).toLowerCase(), p = String(path || '').toLowerCase();
    for (const w of words) if (!(n.indexOf(w) >= 0 || p.indexOf(w) >= 0)) return false;
    return true;
  }
  const searchWords = (text) => String(text === undefined || text === null ? '' : text).toLowerCase().split(/\s+/);

  // ================================================================================================
  // ProfilePlot
  // ================================================================================================

  /* ImageProcessor.getPixelValue(x, y): "Returns Float.NaN if (x,y) is outside the image" (Byte / Short / FloatProcessor). */
  function pixelValue(img, x, y) {
    if (x >= 0 && x < img.width && y >= 0 && y < img.height) return img.data[y * img.width + x];
    return NaN;
  }

  /* ImageProcessor.getLine(x1, y1, x2, y2) with interpolation OFF: "data[i] = getPixelValue((int)Math.round(rx), (int)Math.round(ry))". The
   * interpolating twin is IJRoiTools.lineSamples (ij-proc-roi.js). */
  function lineNearest(img, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const n = jround(Math.sqrt(dx * dx + dy * dy));
    if (!(n <= 67108864)) throw fail('IJ_ROI_TOO_COMPLEX', 'profile too long');
    const xinc = n > 0 ? dx / n : 0, yinc = n > 0 ? dy / n : 0;
    const out = new Float64Array(n + 1);
    let rx = x1, ry = y1;
    for (let i = 0; i <= n; i++) { out[i] = pixelValue(img, jround(rx), jround(ry)); rx += xinc; ry += yinc; }
    return out;
  }

  /* ProfilePlot.getIrregularProfile with `PlotWindow.interpolate` as a parameter: "if (interpolate) value = ip.getInterpolatedValue(x, y); else
   * value = ip.getPixelValue((int)Math.round(x), (int)Math.round(y));" (same stepping as IJRoiTools.irregularProfile). */
  function irregularProfile(img, pts, interpolate, interp) {
    const n = pts.length, inc = 0.01;
    const values = [];
    let x2 = fr(pts[0][0]), y2 = fr(pts[0][1]);
    let lastx = 0.0, lasty = 0.0;
    for (let i = 1; i < n; i++) {
      const x1 = x2, y1 = y2;
      let x = x1, y = y1;
      x2 = fr(pts[i][0]); y2 = fr(pts[i][1]);
      let dx = x2 - x1, dy = y2 - y1;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const xinc = dx * inc / distance, yinc = dy * inc / distance;
      let n2 = jint(distance / inc);
      if (n === 2) n2++;
      do {
        dx = x - lastx; dy = y - lasty;
        const distance2 = Math.sqrt(dx * dx + dy * dy);
        if (distance2 >= 1.0 - inc / 2.0) {
          values.push(interpolate ? interp(img.data, img.width, img.height, x, y) : pixelValue(img, jround(x), jround(y)));
          lastx = x; lasty = y;
        }
        x += xinc; y += yinc;
      } while (--n2 > 0);
    }
    return Float64Array.from(values);
  }

  /* ProfilePlot.getColumnAverageProfile / getRowAverageProfile (interpolation off, NaN pixels skipped):
   *   "double[] profile = new double[rect.width]; … aLine = ip.getLine(rect.x, y, rect.x+rect.width-1, y); … profile[i] += aLine[i]; counts[i]++;"
   *   "profile[i] /= counts[i];" — a column with no value is NaN. The profile has rect.width values (rect.height vertically) whatever the image holds:
   *   ImageProcessor.getLine reads "Float.NaN if (x,y) is outside the image", so the part of the rectangle outside the image gives NaN, never a shorter
   *   profile. A rectangle that does not touch the image at all is refused (ImageJ would plot an empty curve). */
  function rectProfile(img, rect, vertical) {
    const W = img.width, H = img.height;
    if (!(rect.w > 0) || !(rect.h > 0)) throw fail('IJ_EMPTY_ROI', 'the selection is empty');
    if (rect.x >= W || rect.y >= H || rect.x + rect.w <= 0 || rect.y + rect.h <= 0) throw fail('IJ_EMPTY_ROI', 'the selection is outside the image');
    const d = img.data;
    const len = vertical ? rect.h : rect.w;
    const sum = new Float64Array(len), cnt = new Int32Array(len);
    for (let y = Math.max(0, rect.y); y < Math.min(H, rect.y + rect.h); y++) {
      const o = y * W;
      for (let x = Math.max(0, rect.x); x < Math.min(W, rect.x + rect.w); x++) {
        const v = d[o + x];
        if (v !== v) continue;
        const i = vertical ? y - rect.y : x - rect.x;
        sum[i] += v; cnt[i]++;
      }
    }
    for (let i = 0; i < len; i++) sum[i] /= cnt[i];
    return sum;
  }

  /**
   * ProfilePlot(imp, verticalPlot).getProfile() of a straight line, a segmented line or a rectangle.
   *   o = { interpolate (PlotWindow.interpolate, default true), vertical (rectangle: average along the rows), calibration { pixelWidth, pixelHeight } }
   *   → { values: Float64Array, step } with the calibrated distance between two samples ("xInc = cal.pixelWidth"; a straight line with
   *   non-square pixels: calibrated over pixel length; a vertical rectangle profile: cal.pixelHeight).
   */
  function profile(img, roi, o) {
    const T = root.IJRoiTools;
    const opt = o || {};
    const interpolate = opt.interpolate !== false;
    const cal = opt.calibration || {};
    const pw = cal.pixelWidth > 0 ? cal.pixelWidth : 1, ph = cal.pixelHeight > 0 ? cal.pixelHeight : 1;
    if (!roi) throw fail('IJ_BAD_ROI', 'a selection is needed');
    if (T && T.profileBudget) T.profileBudget(roi);
    if (roi.type === 'line') {
      let values;
      if ((roi.width || 0) <= 1) {
        // Line.getPixels: "if (getStrokeWidth()<=1) ip.getLine(x1d, y1d, x2d, y2d)"
        values = interpolate ? (T ? T.lineSamples(img, roi.x1, roi.y1, roi.x2, roi.y2) : lineNearest(img, roi.x1, roi.y1, roi.x2, roi.y2))
          : lineNearest(img, roi.x1, roi.y1, roi.x2, roi.y2);
      } else {
        if (!T) throw fail('IJ_MODULE_MISSING', 'module IJRoiTools is not loaded');
        values = T.wideProfile(img, [[roi.x1, roi.y1], [roi.x2, roi.y2]], jint(roi.width));
      }
      let step = pw;
      if (pw !== ph) {
        const dx = roi.x2 - roi.x1, dy = roi.y2 - roi.y1, pixelLength = Math.sqrt(dx * dx + dy * dy);
        if (pixelLength > 0) step = Math.sqrt((dx * pw) * (dx * pw) + (dy * ph) * (dy * ph)) / pixelLength;
      }
      return { values, step };
    }
    if (roi.type === 'polyline') {
      const lw = jround(roi.width || 0);
      let values;
      if (lw <= 1) {
        if (interpolate && !T) throw fail('IJ_MODULE_MISSING', 'module IJRoiTools is not loaded');
        values = irregularProfile(img, roi.points, interpolate, T ? T.interpolatedValue : null);
      } else {
        if (!T) throw fail('IJ_MODULE_MISSING', 'module IJRoiTools is not loaded');
        values = T.wideProfile(img, roi.points, lw);
      }
      return { values, step: pw };
    }
    if (roi.type === 'rect') {
      const vertical = !!opt.vertical;
      return { values: rectProfile(img, { x: roi.x, y: roi.y, w: roi.w, h: roi.h }, vertical), step: vertical ? ph : pw };
    }
    throw fail('IJ_BAD_ROI', 'a line or a rectangle selection is needed');
  }

  // ================================================================================================
  // Histogram statistics — ByteStatistics / ShortStatistics / FloatStatistics with a histogram range
  // ================================================================================================

  /**
   * The numbers of the histogram window for `bins` bins over [histMin, histMax] ((0, 0) = the pixel value range), of the pixels
   * of `mask` (a box { x, y, w, h, data } or null) of `img` { data, width, height, bitDepth }:
   *   ShortStatistics.getStatistics: "if (histMin==0.0 && histMax==0.0) { histMin = min; histMax = max; } else { if (min<histMin) min = (int)histMin;
   *     if (max>histMax) max = (int)histMax; } binSize = (histMax-histMin+1)/nBins; … for (int i=min; i<=max; i++) { count = hist[i]; if (count>maxCount)
   *     { maxCount = count; dmode = i; } pixelCount += count; sum += i*count; sum2 += (i*i)*count; …"
   *   FloatStatistics.getStatistics / getMode: a pixel counts when "v>=histMin && v<=histMax"; "binSize = (histMax-histMin)/nBins"; the mode is
   *     "dmode = histMin+mode*binSize; if (binSize!=1.0) dmode += binSize/2.0".
   *   ByteStatistics: the 256 bins of 0..255.
   * → { n, mean, stdDev, min, max, dmode, maxCount, histMin, histMax, binSize }
   */
  function histogramStats(img, mask, o) {
    const opt = o || {};
    const nBins = opt.bins > 0 ? opt.bins : 256;
    let histMin = opt.histMin || 0, histMax = opt.histMax || 0;
    const W = img.width, d = img.data, bd = img.bitDepth;
    const mx0 = mask ? mask.x : 0, my0 = mask ? mask.y : 0, mw = mask ? mask.w : W, mh = mask ? mask.h : img.height;
    const each = (fn) => {
      for (let y = 0; y < mh; y++) {
        const o2 = (my0 + y) * W + mx0, m2 = y * mw;
        for (let x = 0; x < mw; x++) if (!mask || mask.data[m2 + x] !== 0) fn(d[o2 + x]);
      }
    };
    let n = 0, sum = 0, sum2 = 0, min, max, dmode = 0, maxCount = 0, binSize;
    if (bd === 32) {
      let roiMin = Number.MAX_VALUE, roiMax = -Number.MAX_VALUE;
      each((v) => { if (v === v && v >= -3.4028234663852886e38 && v <= 3.4028234663852886e38) { if (v < roiMin) roiMin = v; if (v > roiMax) roiMax = v; } });
      min = roiMin; max = roiMax;
      if (histMin === 0.0 && histMax === 0.0) { histMin = min; histMax = max; } else { if (min < histMin) min = histMin; if (max > histMax) max = histMax; }
      binSize = (histMax - histMin) / nBins;
      const scale = nBins / (histMax - histMin);
      const hist = new Int32Array(nBins);
      each((v) => {
        if (v === v && v >= histMin && v <= histMax) {
          n++; sum += v; sum2 += v * v;
          let i = jint(scale * (v - histMin));
          if (i !== i) i = 0;
          if (i >= nBins) i = nBins - 1;
          hist[i]++;
        }
      });
      let mode = 0;
      for (let i = 0; i < nBins; i++) if (hist[i] > maxCount) { maxCount = hist[i]; mode = i; }
      dmode = histMin + mode * binSize;
      if (binSize !== 1.0) dmode += binSize / 2.0;
    } else if (bd === 16) {
      const hist = new Uint32Array(65536);
      each((v) => { hist[v]++; });
      let lo = 0; while (lo < 65535 && hist[lo] === 0) lo++;
      let hi = 65535; while (hi > 0 && hist[hi] === 0) hi--;
      min = lo; max = hi;
      if (histMin === 0.0 && histMax === 0.0) { histMin = min; histMax = max; } else { if (min < histMin) min = jint(histMin); if (max > histMax) max = jint(histMax); }
      binSize = (histMax - histMin + 1) / nBins;
      // "dmode = i" for the most frequent value; getMode() then takes the modal BIN: "maxCount = count" over the binned histogram
      const scale16 = 1.0 / binSize, hMin = jint(histMin), bins16 = new Int32Array(nBins);
      let valueCount = 0;
      for (let i = min; i <= max; i++) {
        const c = hist[i];
        if (c > valueCount) { valueCount = c; dmode = i; }
        n += c; sum += i * c; sum2 += (i * i) * c;
        let idx = jint(scale16 * (i - hMin));
        if (idx >= nBins) idx = nBins - 1;
        bins16[idx] += c;
      }
      for (let i = 0; i < nBins; i++) if (bins16[i] > maxCount) maxCount = bins16[i];
    } else {
      const hist = new Uint32Array(256);
      each((v) => { hist[v]++; });
      let lo = 0; while (lo < 255 && hist[lo] === 0) lo++;
      let hi = 255; while (hi > 0 && hist[hi] === 0) hi--;
      min = lo; max = hi; histMin = 0; histMax = 255; binSize = 1;
      for (let i = 0; i < 256; i++) {
        const c = hist[i];
        if (c > maxCount) { maxCount = c; dmode = i; }   // 256 bins of one value each: the modal bin is the modal value
        n += c; sum += i * c; sum2 += (i * i) * c;
      }
    }
    const mean = sum / n;
    // ImageStatistics.calculateStdDev: "stdDev = (n*sum2-sum*sum)/n; if (stdDev>0.0) stdDev = Math.sqrt(stdDev/(n-1.0)); else stdDev = 0.0;"
    let stdDev = 0;
    if (n > 0) { const v = (n * sum2 - sum * sum) / n; stdDev = v > 0.0 ? Math.sqrt(v / (n - 1.0)) : 0.0; }
    return { n, mean, stdDev, min, max, dmode, maxCount, histMin, histMax, binSize };
  }

  // ================================================================================================
  // Drawing helpers of the "Show:" images
  // ================================================================================================

  /* ImageProcessor.lineTo(int x2, int y2) from the current point (cx, cy), line width 1: "n = max(|dx|,|dy|); xinc = dx!=0 ? (double)dx/n : 0; …
   * for (i=i1; i<=i2; i++) { drawPixel((int)Math.round(x), (int)Math.round(y)); x += xinc; y += yinc; }" — drawPixel ignores a point outside the image. */
  function lineTo(out, w, h, cx, cy, x2, y2, value) {
    const dx = x2 - cx, dy = y2 - cy;
    const absdx = dx >= 0 ? dx : -dx, absdy = dy >= 0 ? dy : -dy;
    const n = absdy > absdx ? absdy : absdx;
    const xinc = dx !== 0 ? dx / n : 0, yinc = dy !== 0 ? dy / n : 0;
    let x = cx, y = cy;
    for (let i = 0; i <= n; i++) {
      const px = jround(x), py = jround(y);
      if (px >= 0 && py >= 0 && px < w && py < h) out[py * w + px] = value;
      x += xinc; y += yinc;
    }
  }

  /** ParticleAnalyzer.drawOutline for a traced polygon: moveTo(first vertex), lineTo each next vertex, then back to the first. */
  function drawPolygon(out, w, h, pts, value) {
    const n = pts.length;
    if (!n) return;
    let cx = pts[0][0], cy = pts[0][1];
    for (let i = 1; i < n; i++) { lineTo(out, w, h, cx, cy, pts[i][0], pts[i][1], value); cx = pts[i][0]; cy = pts[i][1]; }
    lineTo(out, w, h, cx, cy, pts[0][0], pts[0][1], value);
  }

  /* EllipseFitter.drawEllipse(ip): the symmetric outline of an ellipse of the fit (major, minor, theta) centred on (xCenter, yCenter), drawn with moveTo /
   * lineTo. Quoted: "int xc = (int)Math.round(xCenter); … ymax = (int)Math.floor(Math.sqrt(Math.abs(k3 / k2))); if (ymax>maxY) ymax = maxY; if (ymax<1) ymax = 1;
   * … txmin[y] = (int)Math.round(j1 - j2); txmax[y] = (int)Math.round(j1 + j2);". */
  function drawEllipse(out, w, h, fit, value) {
    if (fit.major === 0.0 && fit.minor === 0.0) return;
    const sqr = (x) => x * x;
    const xc = jround(fit.xCenter), yc = jround(fit.yCenter);
    const maxY = h;
    const sint = Math.sin(fit.theta), cost = Math.cos(fit.theta);
    const rmajor2 = 1.0 / sqr(fit.major / 2), rminor2 = 1.0 / sqr(fit.minor / 2);
    const g11 = rmajor2 * sqr(cost) + rminor2 * sqr(sint);
    const g12 = (rmajor2 - rminor2) * sint * cost;
    const g22 = rmajor2 * sqr(sint) + rminor2 * sqr(cost);
    const k1 = -g12 / g11;
    const k2 = (sqr(g12) - g11 * g22) / sqr(g11);
    const k3 = 1.0 / g11;
    let ymax = Math.floor(Math.sqrt(Math.abs(k3 / k2)));
    if (ymax > maxY) ymax = maxY;
    if (ymax < 1) ymax = 1;
    const ymin = -ymax;
    const txmin = new Int32Array(ymax + 1), txmax = new Int32Array(ymax + 1);
    for (let y = 0; y <= ymax; y++) {
      const j2 = Math.sqrt(k2 * sqr(y) + k3), j1 = k1 * y;
      txmin[y] = jround(j1 - j2);
      txmax[y] = jround(j1 + j2);
    }
    let cx = xc + txmin[ymax - 1], cy = yc + ymin;
    for (let y = ymin; y < ymax; y++) {
      const x = y < 0 ? txmax[-y] : -txmin[y];
      lineTo(out, w, h, cx, cy, xc + x, yc + y, value);
      cx = xc + x; cy = yc + y;
    }
    for (let y = ymax; y > ymin; y--) {
      const x = y < 0 ? txmin[-y] : -txmax[y];
      lineTo(out, w, h, cx, cy, xc + x, yc + y, value);
      cx = xc + x; cy = yc + y;
    }
  }

  // ================================================================================================
  // particleImage — the "Show:" image
  // ================================================================================================

  const SHOW_KINDS = ['outlines', 'bareOutlines', 'ellipses', 'masks', 'countMasks'];
  const SHOW_PREFIX = { outlines: 'Drawing of ', bareOutlines: 'Drawing of ', ellipses: 'Drawing of ', masks: 'Mask of ', countMasks: 'Count Masks of ' };

  /** The analysis options a request carries, as ij-analysis.js IJParticles.analyze takes them (pixels; `unit: 'um2'` = calibrated sizes). */
  function analysisOptions(a, calibration, maskBox) {
    const o = Object.assign({}, a || {});
    const pw = calibration && calibration.pixelWidth > 0 ? calibration.pixelWidth : 1, ph = calibration && calibration.pixelHeight > 0 ? calibration.pixelHeight : 1;
    if (o.unit === 'um2') {
      const px = pw * ph;
      if (o.minSize != null) o.minSize = o.minSize / px;
      if (o.maxSize != null) o.maxSize = o.maxSize / px;
    }
    o.calibration = calibration;
    o.maskBox = maskBox || null;
    delete o.roi; delete o.unit; delete o.sink;
    return o;
  }

  const R = root.IJOpRegistry;
  if (R && !R.get('particleImage')) {
    R.define('particleImage', {
      // 'whole': the op sees every plane; `params.planes` (plane indices t*nZ+z) = the slices of a stack to draw ("Process all N images?"), absent = the
      // plane on screen only, an image of one plane as before. RGB images are refused by ImageJ ("RGB images must be thresholded using Image>Adjust>Color Threshold").
      kind: 'newdoc', version: 1, stack: 'whole', rgb: false, bitDepths: [8, 16, 32], channels: 'one', roi: 'mask',
      validate(params) {
        if (!params || SHOW_KINDS.indexOf(params.show) < 0) throw fail('IJ_BAD_ARGS', 'show');
        if (params.planes !== undefined && !(Array.isArray(params.planes) && params.planes.length >= 1 && params.planes.every((p) => Number.isInteger(p) && p >= 0))) throw fail('IJ_BAD_ARGS', 'planes');
        if (params.opts !== undefined && (params.opts === null || typeof params.opts !== 'object')) throw fail('IJ_BAD_ARGS', 'opts');
        if (params.threshold !== undefined && params.threshold !== null && !(params.threshold && isFinite(params.threshold.lower) && isFinite(params.threshold.upper))) throw fail('IJ_BAD_ARGS', 'threshold');
        if (params.rowOffset !== undefined && !(Number.isInteger(params.rowOffset) && params.rowOffset >= 0)) throw fail('IJ_BAD_ARGS', 'rowOffset');
      },
      // the peak of one analysis (IJParticles.scratchBytes: working copy, the pixel list and flood-fill stack at their doubled size, the drawing, the
      // selection's box and the ellipse mask) plus the thresholded mask
      scratchBytes: (info, params) => {
        const P = root.IJParticles, show = params && params.show;
        const base = P && P.scratchBytes ? P.scratchBytes(info.width, info.height, { counts: show === 'countMasks', ellipses: show === 'ellipses', roi: true }) : info.width * info.height * 12;
        const nOut = Array.isArray(params && params.planes) ? params.planes.length : 1;
        const outPlane = info.width * info.height * (show === 'countMasks' ? 2 : 1);
        return base + (params && params.threshold ? info.width * info.height : 0) + (nOut - 1) * outPlane;
      },
      async run(view, params, roi, io) {
        const IJParticles = root.IJParticles;
        if (!IJParticles) throw fail('IJ_MODULE_MISSING', 'module IJParticles is not loaded');
        const W = view.width, H = view.height;
        const c = io.channel !== null && io.channel !== undefined ? io.channel : view.active;
        const ch = view.channels[c];
        if (!ch) throw fail('IJ_BAD_ARGS', 'channel');
        const box = roi ? io.roiMask(roi) : null;
        const show = params.show;
        const counts = show === 'countMasks';
        // the planes drawn: a stack's slices in order (the Count Masks level goes on counting, rt.size() grows across the slices), else the plane on screen
        const planeList = Array.isArray(params.planes) ? params.planes : null;
        const outs = [];
        let offset = params.rowOffset || 0;
        for (const pi of (planeList || [null])) {
        const src = pi === null || pi === undefined ? ch.data : ch.planes[pi];
        if (!src) throw fail('IJ_BAD_ARGS', 'planes');
        if (io.reserve) io.reserve(W * H * (counts ? 2 : 1));
        const out = counts ? new Uint16Array(W * H) : new Uint8Array(W * H);
        // ParticleAnalyzer.analyze: "drawIP.setColor(Color.white); drawIP.fill(); drawIP.setColor(Color.black);" for the drawings (a white page, black marks);
        // the Masks and Count Masks images start at 0 ("if (showChoice==ROI_MASKS || blackBackground) { drawIP.setColor(Color.black); drawIP.fill(); … }"
        // for Count Masks; Masks use an inverted LUT, "else if (showChoice==MASKS&&!blackBackground) drawIP.invertLut();", so 255 marks a particle)
        const drawing = show === 'outlines' || show === 'bareOutlines' || show === 'ellipses';
        if (drawing) out.fill(255);
        let n = 0;
        const T = root.IJRoiTools;
        const sink = (rec, pix, np, index) => {
          n = index;
          if (show === 'masks') { for (let i = 0; i < np; i++) out[pix[i]] = 255; }
          else if (counts) {
            // drawRoiFilledParticle: "int grayLevel = (count < 65535) ? count : 65535;" with count = rt.size()
            // (with "Clear results" off the rows of an earlier run count too: rowOffset = rt.size() before this run)
            const count = index + offset;
            const g = count < 65535 ? count : 65535;
            for (let i = 0; i < np; i++) out[pix[i]] = g;
          } else if (show === 'ellipses') {
            if (!T) throw fail('IJ_MODULE_MISSING', 'module IJRoiTools is not loaded');
            // ImageStatistics.fitEllipse over the particle's mask in its bounding rectangle; "if (r.width>1 && r.height>1)" a mask exists, else the rectangle is used
            const rect = { x: rec.bx, y: rec.by, w: rec.bw, h: rec.bh };
            let m = null;
            if (rect.w > 1 && rect.h > 1) {
              m = new Uint8Array(rect.w * rect.h);
              for (let i = 0; i < np; i++) { const p = pix[i], x = p % W, y = (p - x) / W; m[(y - rect.y) * rect.w + (x - rect.x)] = 1; }
            }
            drawEllipse(out, W, H, T.fitEllipse(m, rect), 0);
          } else drawPolygon(out, W, H, rec.outline, 0);   // drawOutline: "ip.setValue(0.0)" (the labels of Outlines are text items of the page)
          io.check();
        };
        const o = analysisOptions(params.opts, view.calibration, box);
        o.sink = sink;
        o.keepParticles = false;
        // Composite ROIs: the circularity filter reads the length of the particle's selection (ParticleAnalyzer.java:915-927), as doc.particles does
        if (params.composite === true && !o.includeHoles && root.IJRoiTools && root.IJRoiTools.maskPerimeter && root.IJRoi) {
          o.perimeterOf = (outline, pix, np, rect, pw, ph) => {
            const sub = new Uint8Array(rect.w * rect.h);
            for (let k = 0; k < np; k++) { const px = pix[k], x = px % W, y = (px - x) / W; sub[(y - rect.y) * rect.w + (x - rect.x)] = 1; }
            return root.IJRoiTools.maskPerimeter({ type: 'mask', x: rect.x, y: rect.y, w: rect.w, h: rect.h, rle: root.IJRoi.rleEncode(sub) }, pw, ph);
          };
        }
        // ParticleAnalyzer.setThresholdLevels: the analysed pixels are the threshold range when the image has one
        let analysed = src;
        if (params.threshold) {
          const lo = params.threshold.lower, hi = params.threshold.upper;
          analysed = new Uint8Array(W * H);
          for (let i = 0; i < analysed.length; i++) { const v = src[i]; if (v >= lo && v <= hi) analysed[i] = 1; }
        }
        await IJParticles.analyzeAsync(analysed, W, H, o, (f) => io.tick((outs.length + f) / (planeList ? planeList.length : 1), 'op.particles'));
        outs.push(out);
        offset += n;
        }
        await io.tick(1, 'op.particles');
        // ImagePlus(prefix + title, outlines); setCalibration(imp.getCalibration())
        const display = counts ? undefined : { min: 0, max: 255, lut: 'Grays', invert: show === 'masks' };
        const chOut = planeList ? { name: '', color: '#ffffff', planes: outs } : { name: '', color: '#ffffff', data: outs[0] };
        if (display) chOut.display = display;
        const res = {
          name: SHOW_PREFIX[show] + view.name, width: W, height: H, bitDepth: counts ? 16 : 8,
          calibration: view.calibration ? Object.assign({}, view.calibration) : view.calibration,
          channels: [chOut]
        };
        // the slices of the source keep their place (z, t) when every one was drawn; any other subset is a plain stack
        if (planeList) {
          const whole = outs.length === view.nZ * view.nT;
          res.nZ = whole ? view.nZ : outs.length; res.nT = whole ? view.nT : 1; res.hyperstack = whole && !!view.hyperstack && res.nZ > 1 && res.nT > 1;
        }
        return [res];
      }
    });
  }

  // ================================================================================================
  // Histogram of a whole stack — ij.plugin.Histogram "Include all N images?" → ij.process.StackStatistics
  // ================================================================================================

  /**
   * The histogram window numbers over every plane of a stack (one channel), as StackStatistics gives them:
   *   8-bit   the 256 values of every plane summed (sum8BitHistograms), range 0..255, bin 1;
   *   16-bit  one 65536-bin histogram of every plane; histMin / histMax = the stack's own min / max; "binSize = (histMax-histMin+1)/nBins";
   *           a value i falls in bin (int)(i-histMin)/binSize (clamped to the last bin) (ShortStatistics, the same rule);
   *   32-bit  histMin / histMax = the finite min / max of the stack, "binSize = (histMax-histMin)/nBins", bin (int)(scale*(v-histMin)).
   * mean = sum/n, stdDev = ImageStatistics.calculateStdDev. `mask` = the selection's box { x, y, w, h, data } (the same pixels in every plane) or null.
   * `get(i)` returns plane i (a typed array of width*height), `count` planes. → { counts, min, max, binWidth, stats } (the shape of doc.histogram).
   */
  function stackHistogram(count, get, width, height, bd, mask, bins) {
    const nBins = bins > 0 ? bins : 256;
    const mx0 = mask ? mask.x : 0, my0 = mask ? mask.y : 0, mw = mask ? mask.w : width, mh = mask ? mask.h : height;
    const each = (d, fn) => {
      for (let y = 0; y < mh; y++) {
        const o = (my0 + y) * width + mx0, m = y * mw;
        for (let x = 0; x < mw; x++) if (!mask || mask.data[m + x] !== 0) fn(d[o + x]);
      }
    };
    let n = 0, sum = 0, sum2 = 0, min, max, dmode = 0, maxCount = 0, histMin, histMax, binSize;
    let counts;
    if (bd === 32) {
      let lo = Infinity, hi = -Infinity;
      for (let p = 0; p < count; p++) each(get(p), (v) => { if (v === v && v >= -3.4028234663852886e38 && v <= 3.4028234663852886e38) { if (v < lo) lo = v; if (v > hi) hi = v; } });
      min = lo; max = hi; histMin = lo; histMax = hi;
      binSize = (histMax - histMin) / nBins;
      const scale = nBins / (histMax - histMin);
      counts = new Float64Array(nBins);
      for (let p = 0; p < count; p++) {
        each(get(p), (v) => {
          if (v === v && v >= histMin && v <= histMax) {
            n++; sum += v; sum2 += v * v;
            let i = jint(scale * (v - histMin));
            if (i !== i) i = 0;
            if (i >= nBins) i = nBins - 1;
            counts[i]++;
          }
        });
      }
      let mode = 0;
      for (let i = 0; i < nBins; i++) if (counts[i] > maxCount) { maxCount = counts[i]; mode = i; }
      dmode = histMin + mode * binSize;
      if (binSize !== 1.0) dmode += binSize / 2.0;
    } else if (bd === 16) {
      const hist = new Float64Array(65536);
      for (let p = 0; p < count; p++) each(get(p), (v) => { hist[v]++; });
      let lo = 0; while (lo < 65535 && hist[lo] === 0) lo++;
      let hi = 65535; while (hi > 0 && hist[hi] === 0) hi--;
      min = lo; max = hi; histMin = lo; histMax = hi;
      binSize = (histMax - histMin + 1) / nBins;
      const scale = 1.0 / binSize;
      counts = new Float64Array(nBins);
      let valueCount = 0;
      for (let i = min; i <= max; i++) {
        const c = hist[i];
        if (c > valueCount) { valueCount = c; dmode = i; }
        n += c; sum += i * c; sum2 += (i * i) * c;
        let idx = jint(scale * (i - histMin));
        if (idx >= nBins) idx = nBins - 1;
        counts[idx] += c;
      }
      for (let i = 0; i < nBins; i++) if (counts[i] > maxCount) maxCount = counts[i];
    } else {
      counts = new Float64Array(256);
      for (let p = 0; p < count; p++) each(get(p), (v) => { counts[v]++; });
      let lo = 0; while (lo < 255 && counts[lo] === 0) lo++;
      let hi = 255; while (hi > 0 && counts[hi] === 0) hi--;
      min = lo; max = hi; histMin = 0; histMax = 255; binSize = 1;
      for (let i = 0; i < 256; i++) { const c = counts[i]; if (c > maxCount) { maxCount = c; dmode = i; } n += c; sum += i * c; sum2 += (i * i) * c; }
    }
    const mean = n > 0 ? sum / n : NaN;
    let stdDev = 0;
    if (n > 0) { const v = (n * sum2 - sum * sum) / n; stdDev = v > 0.0 ? Math.sqrt(v / (n - 1.0)) : 0.0; }
    return { counts, min: histMin, max: histMax, binWidth: binSize, stats: { n, mean, stdDev, min, max, dmode, maxCount, histMin, histMax, binSize } };
  }

  // The worker command behind Analyze › Histogram when the operator answers "Include all N images?" with Yes. One channel of the document, the
  // planes named by `planes` ('all' | { z:[a,b], t:[a,b] }), the selection `roi` (an area selection; the same pixels in every plane); an RGB image reads
  // as its luminance (`rgbWeighted` = Edit › Options › Conversions › Weighted RGB conversions).
  if (root.IJOpRegistry && typeof root.IJOpRegistry.defineCommand === 'function' && !root.IJOpRegistry.getCommand('doc.stackHistogram')) {
    root.IJOpRegistry.defineCommand('doc.stackHistogram', { pkg: 'ana', long: true, async handler(a, E) {
      if (!a || typeof a !== 'object') throw fail('IJ_BAD_ARGS', 'args');
      const d = E.dims(a.docId);
      // channel 'all' = every channel of the image (ImageJ's StackStatistics reads every slice of a hyperstack, channels included)
      const chans = a.channel === 'all' && !d.rgb ? Array.from({ length: d.nC }, (_, i) => i) : [Number.isInteger(a.channel) && a.channel >= 0 && a.channel < (d.rgb ? 1 : d.nC) ? a.channel : 0];
      const rng = (r, n) => (Array.isArray(r) ? [Math.max(0, r[0]), Math.min(n - 1, r[1])] : [0, n - 1]);
      const pl = a.planes && typeof a.planes === 'object' ? a.planes : {};
      const zr = rng(pl.z, d.nZ), tr = rng(pl.t, d.nT);
      const list = [];
      for (const c of chans) for (let t = tr[0]; t <= tr[1]; t++) for (let z = zr[0]; z <= zr[1]; z++) list.push([z, t, c]);
      if (!list.length) throw fail('IJ_BAD_ARGS', 'planes');
      let mask = null;
      if (a.roi && root.IJRoi) {
        root.IJRoi.validate(a.roi);
        if (root.IJRoi.isArea(a.roi)) {
          const box = root.IJRoi.mask(a.roi, d.width, d.height);
          const x0 = Math.max(0, box.x), y0 = Math.max(0, box.y), x1 = Math.min(d.width, box.x + box.w), y1 = Math.min(d.height, box.y + box.h);
          if (!(x1 > x0) || !(y1 > y0)) throw fail('IJ_EMPTY_ROI', 'the selection is outside the image');
          const w = x1 - x0, h = y1 - y0, data = new Uint8Array(w * h);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = box.data[(y0 + y - box.y) * box.w + (x0 + x - box.x)];
          mask = { x: x0, y: y0, w, h, data };
        }
      }
      const bd = d.rgb ? 8 : d.bitDepth;
      const get = (i) => {
        const [z, t, c] = list[i];
        if (!d.rgb) return E.plane(a.docId, c, z, t);
        return root.IJStack.grayPlane(E.plane(a.docId, 0, z, t), E.plane(a.docId, 1, z, t), E.plane(a.docId, 2, z, t), !!a.rgbWeighted);
      };
      return stackHistogram(list.length, get, d.width, d.height, bd, mask, a.bins);
    } });
  }

  // ================================================================================================
  // PF-gel: text, pen and the small ImageProcessor pieces the gel plots, the surface plot and the line graph share
  // ================================================================================================

  /* AFM advance widths of Helvetica (the Java logical SansSerif on the platforms ImageJ runs on), 32..126, and the jar-measured
   * FontMetrics.getHeight() (tests/fixtures/ij-macro/overlay-golden.json): the same tables as ij-macro-gfx.js, which only the macro worker loads. */
  const W_HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
    278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667,
    944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500,
    278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  /* FontMetrics.charWidth of the jar (SansSerif plain 9 / 12 / 14, characters 32..126; Java hints the advances, so they are not the rounded AFM ones;
   * tools/ij_fixtures/pf/PfGelCases.java fontMetrics). Any other size uses the AFM table above. */
  const JAR_WIDTHS = {
    9: [3, 3, 3, 5, 5, 8, 6, 2, 3, 3, 4, 5, 3, 3, 3, 3, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 3, 3, 5, 5, 5, 5, 9, 6, 6, 7, 7, 6, 6, 7, 7, 3, 5, 6, 5, 7, 7, 7, 6, 7, 7, 6, 5, 7, 6, 9, 5, 7, 6, 3, 3, 3, 3, 5, 3, 5, 5, 5, 5, 5, 4, 5, 5, 2, 2, 5, 2, 8, 5, 5, 5, 5, 3, 5, 3, 5, 6, 6, 5, 6, 4, 3, 3, 3, 5],
    12: [3, 3, 4, 7, 7, 11, 8, 2, 4, 4, 5, 7, 3, 4, 3, 3, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 3, 3, 7, 7, 7, 7, 12, 7, 8, 9, 9, 8, 7, 9, 9, 3, 6, 8, 7, 9, 9, 9, 8, 9, 9, 8, 7, 9, 7, 11, 7, 7, 7, 3, 3, 3, 5, 7, 4, 7, 7, 6, 7, 7, 3, 7, 7, 3, 3, 6, 3, 11, 7, 7, 7, 7, 4, 7, 3, 7, 5, 9, 5, 5, 5, 4, 3, 4, 7],
    14: [4, 5, 5, 8, 8, 12, 9, 3, 5, 5, 5, 8, 4, 5, 4, 4, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 4, 4, 8, 8, 8, 8, 14, 9, 9, 10, 10, 9, 9, 11, 9, 3, 6, 9, 8, 11, 9, 11, 9, 11, 10, 9, 9, 9, 9, 13, 8, 9, 8, 4, 4, 4, 5, 8, 5, 8, 8, 7, 8, 8, 4, 8, 8, 3, 3, 7, 3, 11, 8, 8, 8, 8, 5, 7, 4, 8, 7, 9, 6, 7, 6, 5, 3, 5, 8]
  };
  const JAR_HEIGHT = { 8: 10, 9: 12, 10: 14, 11: 15, 12: 16, 13: 18, 14: 19, 16: 21, 18: 24, 20: 26, 24: 32 };
  const fontHeight = (size) => (Object.prototype.hasOwnProperty.call(JAR_HEIGHT, size) ? JAR_HEIGHT[size] : Math.max(1, Math.round(1.27 * size + 0.9)));
  /** FontMetrics.stringWidth: integer advances, each glyph rounded. */
  function stringWidth(text, size) {
    let w = 0;
    const s = String(text);
    const jar = JAR_WIDTHS[size];
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); w += jar && c >= 32 && c <= 126 ? jar[c - 32] : Math.round((c >= 32 && c <= 126 ? W_HELV[c - 32] : 556) * size / 1000); }
    return w;
  }
  /** The glyphs of `text` (SansSerif `size`, plain) as coverage bytes 0..255 in a box of stringWidth x fontHeight, the baseline at h - descent (descent = h - size - 1).
   *  The browser's font, not Java's: only the pixels of the glyphs differ from the jar. null without a drawing surface. */
  function textCoverage(text, size) {
    const w = stringWidth(text, size), h = fontHeight(size);
    if (w <= 0 || h <= 0 || typeof OffscreenCanvas === 'undefined') return null;
    let ctx = null;
    try { ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); } catch (_) { ctx = null; }
    if (!ctx) return null;
    ctx.font = size + 'px Arial, Helvetica, sans-serif';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.fillText(String(text), 0, size + 1);
    const px = ctx.getImageData(0, 0, w, h).data, cov = new Uint8Array(w * h);
    for (let i = 0; i < cov.length; i++) cov[i] = px[i * 4 + 3];
    return { w, h, cov };
  }
  /** ImageProcessor.drawString(s, x, y) on an 8-bit image, not antialiased: the glyph pixels of the box (x, y - h, w, h) are filled with `value`. */
  function drawText(out, W, H, text, x, y, size, value) {
    const g = textCoverage(text, size);
    if (!g) return;
    for (let j = 0; j < g.h; j++) {
      const py = y - g.h + j;
      if (py < 0 || py >= H) continue;
      for (let i = 0; i < g.w; i++) { const px = x + i; if (px >= 0 && px < W && g.cov[j * g.w + i] >= 128) out[py * W + px] = value; }
    }
  }
  /** ImagePlus.getShortTitle: up to the first blank, without the extension. */
  function shortTitle(title) {
    let t = String(title === undefined || title === null ? '' : title).trim();
    const sp = t.indexOf(' ');
    if (sp > -1) t = t.substring(0, sp);
    const dot = t.lastIndexOf('.');
    if (dot > 0) t = t.substring(0, dot);
    return t;
  }
  /** An 8-bit pen: moveTo / lineTo with ImageProcessor.lineTo's stepping, line width 1 (drawPixel ignores a point outside the image). */
  function makePen(data, W, H, value) {
    let cx = 0, cy = 0;
    return {
      value,
      moveTo(x, y) { cx = x; cy = y; },
      lineTo(x2, y2) { lineTo(data, W, H, cx, cy, x2, y2, this.value); cx = x2; cy = y2; },
      drawLine(x1, y1, x2, y2) { cx = x1; cy = y1; this.lineTo(x2, y2); }
    };
  }
  const jintSat = (v) => (v !== v ? 0 : v >= 2147483647 ? 2147483647 : v <= -2147483648 ? -2147483648 : v < 0 ? Math.ceil(v) : Math.floor(v));

  /** TypeConverter.convertShortToByte / convertFloatToByte with scaling: ImageProcessor.create8BitImage over the display range [min, max]. */
  function toByteScaled(data, bd, min, max) {
    const n = data.length, out = new Uint8Array(n);
    if (bd === 16) {
      const mn = jintSat(min), mx = jintSat(max), scale = 256.0 / (mx - mn + 1);
      for (let i = 0; i < n; i++) { let v = data[i] - mn; if (v < 0) v = 0; v = jintSat(v * scale + 0.5); out[i] = v > 255 ? 255 : v; }
    } else {
      const scale = 255.0 / (max - min);
      for (let i = 0; i < n; i++) { let v = data[i] - min; if (v < 0.0) v = 0.0; const iv = jintSat(v * scale + 0.5); out[i] = iv > 255 ? 255 : iv; }
    }
    return out;
  }

  // ================================================================================================
  // Analyze > Gels — ij.plugin.GelAnalyzer
  // ================================================================================================

  /** GelAnalyzer.plotLanes' sizes: the plot width and height from the lane rectangle, the scale factors and the screen. */
  function gelGeometry(p) {
    const fr0 = p.firstRect;
    let plotWidth = p.vertical ? fr0.h : fr0.w;
    if (plotWidth < 650) plotWidth = 650;
    if (p.vertical) { if (plotWidth > 4 * fr0.h) plotWidth = 4 * fr0.h; } else if (plotWidth > 4 * fr0.w) plotWidth = 4 * fr0.w;
    const vs = p.vscale === 0 ? 1.0 : p.vscale, hs = p.hscale === 0 ? 1.0 : p.hscale;
    const sw = p.screenWidth > 0 ? p.screenWidth : 1920;
    if (plotWidth > sw - jint(sw / 6)) plotWidth = sw - jint(sw / 6);
    plotWidth = jint(plotWidth * hs);
    let plotHeight = jint(plotWidth / 2);
    if (plotHeight < 250) plotHeight = 250;
    plotHeight = jint(plotHeight * vs);
    return { plotWidth, plotHeight, topMargin: 16, bottomMargin: 2 };
  }

  /** The lane profiles (ProfilePlot.getColumnAverageProfile of each lane rectangle of the rotated / inverted copy) and the plot, as GelAnalyzer.plotLanes does. */
  function gelPlot(src, W, H, bd, disp, p) {
    let data = src, w = W, h = H, bits = bd;
    const fr0 = p.firstRect;
    if (p.vertical) {
      // ImageProcessor.rotateLeft: row r of the image, reversed, becomes column r
      data = new src.constructor(W * H); w = H; h = W;
      for (let r = 0; r < H; r++) for (let i = 0; i < W; i++) data[i * w + r] = src[r * W + (W - 1 - i)];
    }
    // the display range stays with the processor (createProcessor copies it)
    const dmin = disp.min, dmax = disp.max;
    if (p.uncalibratedOD && (bits === 16 || bits === 32)) { data = toByteScaled(data, bits, dmin, dmax); bits = 8; }
    if (p.invertPeaks) {
      const o = new data.constructor(data.length), n = data.length;
      if (bits === 8) for (let i = 0; i < n; i++) o[i] = 255 - data[i];
      else if (bits === 16) {
        let mn, mx;
        if (p.fullRange16) { mn = 0; mx = 65535; } else { mn = 65535; mx = 0; for (let i = 0; i < n; i++) { const v = data[i]; if (v < mn) mn = v; if (v > mx) mx = v; } }
        for (let i = 0; i < n; i++) { let v = mx - (data[i] - mn); if (v < 0) v = 0; if (v > 65535) v = 65535; o[i] = v; }
      } else { const mn = fr(dmin), mx = fr(dmax); for (let i = 0; i < n; i++) o[i] = fr(mx - fr(data[i] - mn)); }
      data = o;
    }
    const nLanes = p.lanes.length, profiles = [];
    let min = Number.MAX_VALUE, max = -Number.MAX_VALUE, odMin = Number.MAX_VALUE, odMax = -Number.MAX_VALUE;
    for (let i = 0; i < nLanes; i++) {
      const rect = p.vertical ? { x: fr0.y, y: h - p.lanes[i] - fr0.w, w: fr0.h, h: fr0.w } : { x: fr0.x, y: p.lanes[i], w: fr0.w, h: fr0.h };
      const prof = rectProfile({ data, width: w, height: h }, rect, false);
      let pmin = prof[0], pmax = prof[0];
      for (let k = 1; k < prof.length; k++) { const v = prof[k]; if (v < pmin) pmin = v; else if (v > pmax) pmax = v; }
      if (pmin < min) min = pmin;
      if (pmax > max) max = pmax;
      if (p.uncalibratedOD) {
        for (let k = 0; k < prof.length; k++) { const v = 0.434294481 * Math.log(255.0 / (255.0 - prof[k])); if (v < odMin) odMin = v; if (v > odMax) odMax = v; prof[k] = v; }
      }
      profiles.push(prof);
    }
    if (p.uncalibratedOD) { min = odMin; max = odMax; }
    const g = gelGeometry(p), plotWidth = g.plotWidth, plotHeight = g.plotHeight, topMargin = g.topMargin;
    const PH = topMargin + nLanes * plotHeight + g.bottomMargin;
    const out = new Uint8Array(plotWidth * PH).fill(255);
    const pen = makePen(out, plotWidth, PH, 0);
    // the border: five lines, then the line two rows above the bottom
    pen.moveTo(0, 0); pen.lineTo(plotWidth - 1, 0); pen.lineTo(plotWidth - 1, PH - 1); pen.lineTo(0, PH - 1); pen.lineTo(0, 0);
    pen.moveTo(0, PH - 2); pen.lineTo(plotWidth - 1, PH - 2);
    drawText(out, plotWidth, PH, p.title + '; ' + (p.uncalibratedOD ? 'Uncalibrated OD' : 'Uncalibrated'), 5, topMargin, 12, 0);
    const xScale = plotWidth / profiles[0].length;
    const yScale = (max - min) === 0.0 ? 1.0 : plotHeight / (max - min);
    for (let i = 0; i < nLanes; i++) {
      const prof = profiles[i], top = i * plotHeight + topMargin, base = top + plotHeight;
      pen.moveTo(0, base);
      pen.lineTo(jintSat(prof.length * xScale), base);
      pen.moveTo(0, base - jintSat((prof[0] - min) * yScale));
      for (let j = 1; j < prof.length; j++) pen.lineTo(jintSat(j * xScale + 0.5), base - jintSat((prof[j] - min) * yScale + 0.5));
    }
    return { data: out, width: plotWidth, height: PH, plotHeight };
  }

  /** PlotsCanvas.labelPeaks: each measured peak gets its percentage (or its area) printed in the plot, below the curve when the white space under it is free. */
  function gelLabel(out, W, H, p) {
    const total = p.entries.reduce((a, e) => a + e.measured, 0);
    const o = new Uint8Array(out);
    const labels = [];
    for (const e of p.entries) {
      const s = p.percent ? d2s((e.measured / total) * 100, 2) : d2s(e.measured, 0);
      const sw = stringWidth(s, 9), r = e.rect;
      const x = r.x + jint(r.w / 2) - jint(sw / 2);
      let y = r.y + jint(r.h * 3 / 4) + 9;
      let fits = true;
      for (let j = 0; j < sw; j++) { const px = x + j; if (y < 0 || y >= H || px < 0 || px >= W || o[y * W + px] !== 255) { fits = false; break; } }
      fits = fits && e.measured > 500;
      if (r.h >= (p.plotHeight - 11)) fits = true;
      if (!fits) y = r.y - 2;
      drawText(o, W, H, s, x, y, 9, 0);
      labels.push({ s, x, y, w: sw, h: fontHeight(9) });
    }
    return { data: o, labels };
  }

  /** PlotsCanvas.mousePressed: "area = stats.pixelCount+perimeter/2.0" (the area under the border), then calibrated. */
  function gelPeakArea(pixelCount, perimeter, pw, ph) { return (pixelCount + perimeter / 2.0) * pw * ph; }

  /** Draws a straight line selection into the plot (PlotsCanvas.mouseReleased: Line.drawPixels with line width 1, in black). */
  function gelDrawLine(data, W, H, l) {
    const o = new Uint8Array(data);
    const pen = makePen(o, W, H, 0);
    pen.moveTo(jround(l.x1), jround(l.y1));
    pen.lineTo(jround(l.x2), jround(l.y2));
    return o;
  }

  const GR = root.IJOpRegistry;
  if (GR && !GR.get('gelPlot')) {
    // GelAnalyzer is a PlugIn that reads imp.getProcessor(): the plane on screen, one grey channel for RGB; the selection is the lane rectangles of params
    GR.define('gelPlot', {
      kind: 'newdoc', version: 1, stack: 'plane', rgb: 'gray', bitDepths: [8, 16, 32], channels: 'one', roi: 'ignore',
      validate(p) {
        const okRect = (r) => r && [r.x, r.y, r.w, r.h].every(Number.isInteger) && r.w > 0 && r.h > 0;
        if (!p || !okRect(p.firstRect) || !Array.isArray(p.lanes) || p.lanes.length < 1 || p.lanes.length > 100 || !p.lanes.every(Number.isInteger)) throw fail('IJ_BAD_ARGS', 'lanes');
        if (typeof p.title !== 'string') throw fail('IJ_BAD_ARGS', 'title');
      },
      scratchBytes: (info, p) => { const g = gelGeometry(p); return info.width * info.height * 12 + g.plotWidth * (16 + p.lanes.length * g.plotHeight + 2) * 2; },
      async run(view, p, roi, io) {
        const c = io.channel !== null && io.channel !== undefined ? io.channel : view.active;
        const ch = view.channels[c];
        if (!ch) throw fail('IJ_BAD_ARGS', 'channel');
        const res = gelPlot(ch.data, view.width, view.height, view.bitDepth, ch.display || { min: 0, max: 255 }, p);
        await io.tick(1, 'op.gelPlot');
        return [{
          name: 'Plots of ' + shortTitle(p.title), width: res.width, height: res.height, bitDepth: 8,
          calibration: { pixelWidth: 1, pixelHeight: 1, pixelDepth: 1, unit: 'pixel' },
          channels: [{ name: '', color: '#ffffff', data: res.data, display: { min: 0, max: 255, lut: 'Grays', invert: false } }]
        }];
      }
    });
    GR.define('gelDrawLine', {
      kind: 'pixel', version: 1, stack: 'plane', rgb: false, bitDepths: [8], preview: false, roi: 'ignore',
      validate(p) { if (!p || ![p.x1, p.y1, p.x2, p.y2].every((v) => typeof v === 'number' && isFinite(v))) throw fail('IJ_BAD_ARGS', 'line'); },
      scratchBytes: () => 0,
      prepare(view, c, p) { return { whole: true, apron: { x: 0, y: 0 }, fn: (src) => gelDrawLine(src.data, src.width, src.height, p) }; }
    });
    GR.define('gelLabel', {
      kind: 'pixel', version: 1, stack: 'plane', rgb: false, bitDepths: [8], preview: false, roi: 'ignore',
      validate(p) { if (!p || !Array.isArray(p.entries) || !p.entries.length || !Number.isInteger(p.plotHeight)) throw fail('IJ_BAD_ARGS', 'entries'); },
      scratchBytes: () => 0,
      prepare(view, c, p) { return { whole: true, apron: { x: 0, y: 0 }, fn: (src) => gelLabel(src.data, src.width, src.height, p).data }; }
    });
    GR.define('gelPeak', {
      // the wand outline of a peak: pixelCount of the selection and its length (Roi.getLength of a traced outline)
      kind: 'compute', version: 1, stack: 'plane', rgb: 'gray', channels: 'one', roi: 'mask', bitDepths: [8, 16, 32],
      run(view, p, roi, io) {
        if (!roi) throw fail('IJ_BAD_ROI', 'a selection is needed');
        const box = io.roiMask(roi);
        let n = 0;
        if (box && box.data) for (let i = 0; i < box.data.length; i++) if (box.data[i]) n++;
        // Roi.getLength of the wand's traced outline
        const perimeter = root.IJRoi.perimeter(roi, 1, 1);
        return { pixelCount: n, perimeter };
      }
    });
  }

  // ================================================================================================
  // Analyze > Tools > Analyze Line Graph — ij.plugin.filter.LineGraphAnalyzer (Michael Schmid, 2022)
  // ================================================================================================

  const LG_MAX_EXTRAPOLATE = 10, LG_MAX_Y_JUMP = 10;
  const FLT_MAX = 3.4028234663852886e38;

  /** An expandable float array (ij.util.FloatArray): values are kept as floats. */
  function floatArray() {
    const a = [];
    return { size: () => a.length, get: (i) => a[i], set: (i, v) => { a[i] = fr(v); }, add: (v) => { a.push(fr(v)); }, clear: () => { a.length = 0; }, toArray: () => a.slice() };
  }
  /** ij.util.Tools.rank(double[]): the indices sorted by Double.compareTo (stable). */
  function rank(values) {
    const idx = values.map((_, i) => i);
    const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : x === y ? 0 : (x !== x ? (y !== y ? 0 : 1) : -1));
    idx.sort((i, j) => cmp(values[i], values[j]));
    return idx;
  }
  function makeExtrapolator() {
    const e = { counter: 0, sumX: 0, sumY: 0, sumXY: 0, sumX2: 0, firstX: 0, firstY: NaN };
    return {
      clear() { e.counter = 0; e.sumX = 0; e.sumY = 0; e.sumXY = 0; e.sumX2 = 0; e.firstY = NaN; },
      add(x, y) { e.counter++; e.sumX += x; e.sumY += y; e.sumXY += x * y; e.sumX2 += x * x; if (e.firstY !== e.firstY) { e.firstX = x; e.firstY = y; } },
      extrapolate(x) {
        if (e.counter <= 0) return NaN;
        let slope = (e.sumXY - e.sumX * e.sumY / e.counter) / (e.sumX2 - e.sumX * e.sumX / e.counter);
        if (slope !== slope && Math.abs(x - e.firstX) <= 3) slope = 0;
        return e.firstY + slope * (x - e.firstX);
      }
    };
  }

  /**
   * LineGraphAnalyzer.analyze on the pixels `value(x, y)` (float pixel values, NaN-free) of the rectangle `rect`, inside `inside(x, y)`.
   *   thr = { lo, hi } the foreground range. cal = { pixelWidth, pixelHeight, xOrigin, yOrigin, invertY, scaled }.
   * â†’ null when nothing is foreground, else { x: [..], curves: [[..]] } in plot order (curves with many points first); NaN marks a gap.
   */
  function lineGraph(value, inside, rect, imageHeight, thr, cal) {
    let xStart = -1;
    const xData = floatArray(), yDataAll = [];
    const yValuesLo = floatArray(), yValuesHi = floatArray(), curveValuesLo = floatArray(), curveValuesHi = floatArray();
    const extrapolator = makeExtrapolator();
    const addPoint = (n, x, yLo, yHi) => {
      if (n < 0) { yDataAll.push(floatArray()); n = yDataAll.length - 1; curveValuesLo.add(yLo); curveValuesHi.add(yHi); }
      const arr = yDataAll[n];
      for (let i = arr.size(); i < x; i++) arr.add(NaN);
      arr.add(0.5 * fr(yLo + yHi));
      curveValuesLo.set(n, yLo); curveValuesHi.set(n, yHi);
    };
    const extrapolated = (arr, x) => {
      extrapolator.clear();
      for (let i = 0, ix = x - 1; ix >= 0; ix--) {
        if (ix >= arr.size()) continue;
        const y = arr.get(ix);
        if (y !== y && ix < x - LG_MAX_EXTRAPOLATE && i === 0) return NaN;
        if (ix < x - LG_MAX_EXTRAPOLATE) break;
        if (y === y) { extrapolator.add(ix, y); i++; }
      }
      return fr(extrapolator.extrapolate(x));
    };
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      let lastIsForeground = false;
      for (let y = rect.y; y < rect.y + rect.h; y++) {
        let isForeground = false;
        if (inside(x, y)) { const v = value(x, y); isForeground = v >= thr.lo && v <= thr.hi; }
        if (isForeground) {
          if (!lastIsForeground) { yValuesLo.add(y); lastIsForeground = true; if (xStart < 0) xStart = x; }
        } else if (lastIsForeground) { yValuesHi.add(y - 1); lastIsForeground = false; }
      }
      if (yValuesLo.size() > yValuesHi.size()) yValuesHi.add(rect.y + rect.h - 1);
      if (xStart >= 0) xData.add((x - cal.xOrigin) * cal.pixelWidth);
      if (yValuesLo.size() > 0) {
        const missing = new Array(yDataAll.length).fill(0);
        for (let n = 0; n < yDataAll.length; n++) {
          const arr = yDataAll[n];
          for (let ix = x - xStart - 1; ix >= 0 && ix >= x - xStart - LG_MAX_EXTRAPOLATE; ix--) if (ix >= arr.size() || Number.isNaN(arr.get(ix))) missing[n]++;
        }
        const ranks = rank(missing);
        for (let i = 0; i < ranks.length; i++) {
          const n = ranks[i];
          const yExtrapolated = extrapolated(yDataAll[n], x - xStart);
          let minDistance = Number.MAX_VALUE, jOfMinDist = -1;
          for (let j = 0; j < yValuesLo.size(); j++) {
            const yValue = 0.5 * fr(yValuesLo.get(j) + yValuesHi.get(j));
            let distance = Math.abs(yExtrapolated - yValue);
            const tolerance = yValuesHi.get(j) - yValuesLo.get(j) + 1;
            distance = Math.sqrt(distance * distance + tolerance * tolerance) - tolerance;
            let overlap = NaN;
            if (!Number.isNaN(curveValuesLo.get(n))) {
              overlap = Math.min(curveValuesHi.get(n) - yValuesLo.get(j), yValuesHi.get(j) - curveValuesLo.get(n));
              if (overlap >= -1) distance *= 0.2;
            }
            if (distance < minDistance && (distance <= LG_MAX_Y_JUMP || overlap > -1)) { minDistance = distance; jOfMinDist = j; }
          }
          if (jOfMinDist >= 0) {
            addPoint(n, x - xStart, yValuesLo.get(jOfMinDist), yValuesHi.get(jOfMinDist));
            yValuesLo.set(jOfMinDist, NaN);
          }
        }
        for (let j = 0; j < yValuesLo.size(); j++) {
          if (!Number.isNaN(yValuesLo.get(j))) {
            for (let n = 0; n < yDataAll.length; n++) {
              if (yDataAll[n].size() < x - xStart - LG_MAX_EXTRAPOLATE) { addPoint(n, x - xStart, yValuesLo.get(j), yValuesHi.get(j)); yValuesLo.set(j, NaN); break; }
            }
          }
          if (!Number.isNaN(yValuesLo.get(j))) addPoint(-1, x - xStart, yValuesLo.get(j), yValuesHi.get(j));
        }
        yValuesLo.clear(); yValuesHi.clear();
      }
      for (let n = 0; n < yDataAll.length; n++) if (yDataAll[n].size() < x - xStart) curveValuesLo.set(n, NaN);
    }
    if (xData.size() === 0) return null;
    let maxlen = 0;
    for (const a of yDataAll) if (a.size() > maxlen) maxlen = a.size();
    const points = yDataAll.map((arr) => { let c = 0; for (let ix = 0; ix < arr.size(); ix++) if (!Number.isNaN(arr.get(ix))) c++; return c; });
    const ranks = rank(points);
    let xArray = xData.toArray();
    if (xArray.length > maxlen) xArray = xArray.slice(0, maxlen);
    const curves = [];
    for (let i = ranks.length - 1; i >= 0; i--) {
      const yArray = yDataAll[ranks[i]].toArray();
      for (let j = 0; j < yArray.length; j++) {
        // Calibration.getY(y, height) when scaled, else "height - 1 - y"
        if (cal.scaled) yArray[j] = fr(cal.invertY ? (cal.yOrigin !== 0 ? (cal.yOrigin - yArray[j]) * cal.pixelHeight : (imageHeight - yArray[j] - 1) * cal.pixelHeight) : (yArray[j] - cal.yOrigin) * cal.pixelHeight);
        else yArray[j] = fr(imageHeight - 1 - yArray[j]);
      }
      curves.push(yArray);
    }
    return { x: xArray, curves };
  }

  const LR = root.IJOpRegistry;
  if (LR && !LR.get('lineGraph')) {
    LR.define('lineGraph', {
      // DOES_ALL | NO_CHANGES: every type (an RGB image through its grey value); only the pixels inside the selection are read
      kind: 'compute', version: 1, stack: 'plane', rgb: 'gray', channels: 'one', roi: 'mask', bitDepths: [8, 16, 32],
      validate(p) { if (p && p.threshold !== undefined && p.threshold !== null && !(isFinite(p.threshold.lower) && isFinite(p.threshold.upper))) throw fail('IJ_BAD_ARGS', 'threshold'); },
      scratchBytes: (info) => info.width * info.height * 4,
      run(view, p, roi, io) {
        const c = io.channel !== null && io.channel !== undefined ? io.channel : view.active;
        const ch = view.channels[c];
        if (!ch) throw fail('IJ_BAD_ARGS', 'channel');
        const W = view.width, H = view.height, d = ch.data;
        const box = roi ? io.roiMask(roi) : null;
        // ip.getRoi(): the bounds of the selection (the whole image without one)
        const rect = box && box.w > 0 && box.h > 0 ? { x: Math.max(0, box.x), y: Math.max(0, box.y), w: Math.min(W, box.x + box.w) - Math.max(0, box.x), h: Math.min(H, box.y + box.h) - Math.max(0, box.y) } : { x: 0, y: 0, w: W, h: H };
        const inside = box && box.data ? (x, y) => { const i = x - box.x, j = y - box.y; return i >= 0 && j >= 0 && i < box.w && j < box.h && box.data[j * box.w + i] !== 0; } : () => true;
        let lo, hi;
        if (p.threshold) { lo = p.threshold.lower; hi = p.threshold.upper; }
        else {
          // "if (minThreshold == NO_THRESHOLD) assume a bright background and 50% threshold": the display range's middle
          const mid = 0.5 * ((ch.display ? ch.display.min : 0) + (ch.display ? ch.display.max : 255));
          const inv = !!(ch.display && ch.display.invert);
          lo = inv ? mid : -FLT_MAX; hi = inv ? FLT_MAX : mid;
        }
        const cal = Object.assign({ pixelWidth: 1, pixelHeight: 1, xOrigin: 0, yOrigin: 0, invertY: false, scaled: false }, p.calibration || {});
        const res = lineGraph((x, y) => d[y * W + x], inside, rect, H, { lo, hi }, cal);
        return res ? { x: Array.from(res.x), curves: res.curves.map((a) => Array.from(a, (v) => (v !== v ? null : v))) } : { x: [], curves: [] };
      }
    });
  }

  // ================================================================================================
  // Analyze > Surface Plot — ij.plugin.SurfacePlotter
  // ================================================================================================

  const SP_PLOT_WIDTH = 350, SP_FONT = 14;
  const SP_ANGLE = (35 / 360.0) * 2.0 * Math.PI, SP_YINC2 = Math.sin((15.0 / 360.0) * 2.0 * Math.PI);

  /** ImageProcessor.getBestIndex(Color): the LUT entry nearest to (r, g, b), the first on a tie. */
  function bestIndex(lut, r1, g1, b1) {
    let minD = Infinity, minI = 0;
    for (let i = 0; i < 256; i++) {
      const dr = lut[i] - r1, dg = lut[256 + i] - g1, db = lut[512 + i] - b1, d = dr * dr + dg * dg + db * db;
      if (d < minD) { minD = d; minI = i; }
      if (d === 0) break;
    }
    return minI;
  }
  /** ByteProcessor.filter(BLUR_MORE) of a whole image: the edge pixels read their nearest neighbours. */
  function blurMore8(s, W, H) {
    const o = new Uint8Array(s.length);
    for (let y = 0; y < H; y++) {
      const r0 = (y > 0 ? y - 1 : 0) * W, r1 = y * W, r2 = (y < H - 1 ? y + 1 : H - 1) * W;
      for (let x = 0; x < W; x++) {
        const a = x > 0 ? x - 1 : 0, c = x < W - 1 ? x + 1 : W - 1;
        o[y * W + x] = ((s[r0 + a] + s[r0 + x] + s[r0 + c] + s[r1 + a] + s[r1 + x] + s[r1 + c] + s[r2 + a] + s[r2 + x] + s[r2 + c] + 4) / 9) | 0;
      }
    }
    return o;
  }
  /** ByteProcessor.rotate(angle) of the whole image, bilinear, background `bg` (ByteProcessor.java 1.54p). */
  function rotate8(src, W, H, angle, bg) {
    if (angle % 360 === 0) return src;
    const out = new Uint8Array(W * H);
    const cX = (W - 1) / 2.0, cY = (H - 1) / 2.0;
    const ar = -angle / (180.0 / Math.PI), ca = Math.cos(ar), sa = Math.sin(ar);
    const tmp1 = cY * sa - cX * ca, tmp2 = -cX * sa - cY * ca;
    const xlimit = W - 1.0, xlimit2 = W - 1.001, ylimit = H - 1.0, ylimit2 = H - 1.001;
    let index = 0;
    for (let y = 0; y < H; y++) {
      const tmp3 = tmp1 - y * sa + cX, tmp4 = tmp2 + y * ca + cY;
      for (let x = 0; x < W; x++) {
        let xs = x * ca + tmp3, ys = x * sa + tmp4;
        if (xs >= -0.01 && xs < W && ys >= -0.01 && ys < H) {
          if (xs < 0.0) xs = 0.0;
          if (xs >= xlimit) xs = xlimit2;
          if (ys < 0.0) ys = 0.0;
          if (ys >= ylimit) ys = ylimit2;
          const xb = jint(xs), yb = jint(ys), xf = xs - xb, yf = ys - yb, off = yb * W + xb;
          const ll = src[off], lr = src[off + 1], ur = src[off + W + 1], ul = src[off + W];
          const ua = ul + xf * (ur - ul), la = ll + xf * (lr - ll);
          out[index++] = (jint(la + yf * (ua - la) + 0.5)) & 255;
        } else out[index++] = bg;
      }
    }
    return out;
  }
  const javaDoubleText = (v) => (Number.isInteger(v) && Math.abs(v) < 1e7 ? v.toFixed(1) : String(v));
  const unitsOf = (u) => (u === 'pixel' ? 'pixels' : u === 'micron' ? 'microns' : u === 'inch' ? 'inches' : u);

  /** The antialiased glyphs of `text` blended onto an 8-bit image (the AA branch of ImageProcessor.drawString2 when the box lies inside the image). */
  function drawTextAA(out, W, H, text, x, y, size, value) {
    const g = textCoverage(text, size);
    if (!g) return;
    const aa = x >= 0 && y - g.h >= 0;
    for (let j = 0; j < g.h; j++) {
      const py = y - g.h + j;
      if (py < 0 || py >= H) continue;
      for (let i = 0; i < g.w; i++) {
        const px = x + i;
        if (px < 0 || px >= W) continue;
        const a = g.cov[j * g.w + i];
        if (aa) { if (a) out[py * W + px] = jround(out[py * W + px] * (1 - a / 255) + value * (a / 255)); } else if (a >= 128) out[py * W + px] = value;
      }
    }
  }
  /** SurfacePlotter.drawString(ip, s, a): the label rotated by `a` degrees, white page, black glyphs. â†’ { w, h, data } */
  function surfaceLabel(s, a, blackFill) {
    const w = stringWidth(s, SP_FONT), h = fontHeight(SP_FONT);
    const hw = jint(w / 2), hh = jint(h / 2);
    const r = Math.sqrt(hw * hw + hh * hh), aR = (a / 360.0) * 2.0 * Math.PI, aBase = Math.acos(hw / r);
    let ipW = jint(Math.abs(r * Math.cos(aBase + aR))), ipH = jint(Math.abs(r * Math.sin(aBase + aR)));
    if (jint(Math.abs(r * Math.cos(-aBase + aR))) > ipW) ipW = jint(Math.abs(r * Math.cos(-aBase + aR)));
    if (jint(Math.abs(r * Math.sin(-aBase + aR))) > ipH) ipH = jint(Math.abs(r * Math.sin(-aBase + aR)));
    ipW *= 2; ipH *= 2;
    const tW = ipW > w ? ipW : w;
    if (tW <= 0 || ipH <= 0) return null;
    let t = new Uint8Array(tW * ipH).fill(255);
    drawTextAA(t, tW, ipH, s, jint(tW / 2) - jint(w / 2), jint(ipH / 2) + jint(h / 2), SP_FONT, 0);
    t = rotate8(t, tW, ipH, -a, 255);
    const x0 = jint(tW / 2) - jint(ipW / 2), cw = Math.min(ipW, tW - x0);
    const crop = new Uint8Array(cw * ipH);
    for (let y = 0; y < ipH; y++) for (let x = 0; x < cw; x++) crop[y * cw + x] = t[y * tW + x0 + x];
    if (blackFill) for (let i = 0; i < crop.length; i++) crop[i] = 255 - crop[i];
    return { w: cw, h: ipH, data: crop };
  }

  /**
   * SurfacePlotter.makeSurfacePlot for an 8-bit gray LUT image: src8 (W x H, already scaled to 8 bits by the display range), the selection's
   * rectangle `roi`, the options, `lut` = the image's LUT table (768 bytes) or null (gray), `invertedLut`, calibration `cal`, the display range
   * [dmin, dmax] and bit depth `bd` (axis labels). â†’ { data, width, height, lut }
   */
  async function surfacePlot(src8, W, H, roi, o, ctx) {
    const polygons = o.oneToOne ? roi.h : jint(SP_PLOT_WIDTH * (o.polygon / 100.0) / 4);
    const xinc = 0.8 * SP_PLOT_WIDTH * Math.sin(SP_ANGLE) / polygons, yinc = 0.8 * SP_PLOT_WIDTH * Math.cos(SP_ANGLE) / polygons;
    const G = root.IJGeom && root.IJGeom.kernels;
    if (!G || !G.resizeImage) throw fail('IJ_MODULE_MISSING', 'module IJGeom is not loaded');
    // ip.setInterpolate(!oneToOne); ip.resize(plotWidth, polygons)
    let ip = await G.resizeImage(src8, W, H, 8, roi, SP_PLOT_WIDTH, polygons, o.oneToOne ? 0 : 1, false);
    ip = Uint8Array.from(ip);
    const width = SP_PLOT_WIDTH, height = polygons;
    if (ctx.invertedLut) for (let i = 0; i < ip.length; i++) ip[i] = 255 - ip[i];
    if (o.whiteBackground) for (let i = 0; i < ip.length; i++) ip[i] = 255 - ip[i];
    if (o.smooth) ip = blurMore8(ip, width, height);
    let xstart = 10.0;
    const profileH = jint(256 + width * SP_YINC2);
    let ystart = SP_YINC2 * width;
    const ybase = jint(ystart + 0.5);
    let windowWidth = jint(SP_PLOT_WIDTH + polygons * Math.abs(xinc) + 20.0);
    let windowHeight = jint(profileH + polygons * yinc + 10.0);
    let p1x = 0, p1y = 0, p2x = 0, p2y = 0, p3x = 0, p3y = 0;
    if (o.axis) {
      xstart += 50 + 20; ystart += 10; windowWidth += 60 + 20; windowHeight += 20;
      p1x = xstart; p1y = ystart + 255; p2x = xstart + xinc * height; p2y = p1y + yinc * height; p3x = p2x + width - 1; p3y = p2y - SP_YINC2 * width;
    }
    const prof = new Uint8Array(width * profileH).fill(255);
    if (o.shade) {
      const column = new Uint8Array(255);
      for (let row = 0; row < 255; row++) column[row] = o.whiteBackground ? row : 255 - row;
      const base = profileH - 255;
      for (let col = 0; col < width; col++) {
        const y0 = base - jint(SP_YINC2 * col + 0.5);
        for (let k = 0; k < 255; k++) { const yy = y0 + k; if (yy >= 0 && yy < profileH) prof[yy * width + col] = column[k]; }
      }
    } else prof.fill(254);
    const snapshot = Uint8Array.from(prof);
    // the LUT of the plot: the image's (inverted again when it was inverting), fixLut for a colour table
    const srcLut = ctx.lut || null;
    const grayLut = !srcLut || (() => { for (let i = 0; i < 256; i++) if (srcLut[i] !== srcLut[256 + i] || srcLut[i] !== srcLut[512 + i]) return false; return true; })();
    let lut2 = new Uint8Array(768);
    if (o.shade && srcLut) lut2.set(srcLut); else for (let i = 0; i < 256; i++) { lut2[i] = i; lut2[256 + i] = i; lut2[512 + i] = i; }
    if (o.shade && ctx.invertedLut) for (let k = 0; k < 3; k++) for (let i = 0; i < 128; i++) { const t = lut2[k * 256 + i]; lut2[k * 256 + i] = lut2[k * 256 + 255 - i]; lut2[k * 256 + 255 - i] = t; }
    if (o.shade && !grayLut) {
      for (let k = 0; k < 3; k++) { lut2[k * 256] = 0; lut2[k * 256 + 255] = 255; }
    }
    const out = new Uint8Array(windowWidth * windowHeight).fill(o.blackFill ? 0 : 255);
    const pen = makePen(out, windowWidth, windowHeight, 0);
    for (let row = 0; row < height; row++) {
      const profile = new Float64Array(width);
      for (let i = 0; i < width; i++) profile[i] = ip[row * width + i];
      // clearAboveProfile
      let ydelta = 0.0;
      for (let x = 0; x < width; x++) {
        ydelta += SP_YINC2;
        const top = profileH - jint(profile[x] + ydelta);
        for (let y = 0; y < top && y < profileH; y++) prof[y * width + x] = 255;
      }
      const ixstart = jint(xstart + 0.5), iystart = jint(ystart + 0.5);
      // ip2.copyBits(ipProfile, ixstart, iystart-ybase, COPY_TRANSPARENT): 255 is transparent
      const ox = ixstart, oy = iystart - ybase;
      for (let y = 0; y < profileH; y++) {
        const dy = oy + y;
        if (dy < 0 || dy >= windowHeight) continue;
        for (let x = 0; x < width; x++) { const dx = ox + x; if (dx < 0 || dx >= windowWidth) continue; const s = prof[y * width + x]; if (s !== 255) out[dy * windowWidth + dx] = s; }
      }
      prof.set(snapshot);
      if (o.wireframe) {
        pen.value = 0;
        let yd = 0.0;
        pen.moveTo(ixstart, jint(ystart + 255.5 - profile[0]));
        for (let i = 1; i < width; i++) { yd += SP_YINC2; pen.lineTo(ixstart + i, jint(ystart + 255.5 - (profile[i] + yd))); }
        pen.drawLine(ixstart, iystart + 255, ixstart + width - 1, jint(ystart + 255.5 - yd));
        pen.drawLine(ixstart, iystart + 255 - jint(profile[0] + 0.5), ixstart, iystart + 255);
        pen.drawLine(ixstart + width - 1, jint(ystart + 255.5 - yd), ixstart + width - 1, jint(ystart + 255.5 - (profile[width - 1] + yd)));
      }
      xstart += xinc; ystart += yinc;
      if ((row % 10) === 0 && ctx.check) ctx.check();
    }
    let WW = windowWidth, HH = windowHeight;
    // "if (!lut.isGrayscale() && showGrayscale) ip2 = ip2.convertToRGB();" (inside the axis branch): the plot becomes a 24-bit picture through its LUT
    const rgb = !!(o.axis && o.shade && !grayLut);
    let planes = [out];
    if (rgb) {
      planes = [new Uint8Array(out.length), new Uint8Array(out.length), new Uint8Array(out.length)];
      for (let i = 0; i < out.length; i++) { const v = out[i]; planes[0][i] = lut2[v]; planes[1][i] = lut2[256 + v]; planes[2][i] = lut2[512 + v]; }
    }
    if (o.axis) {
      // ColorProcessor.setColor(Color.black | white) is the exact colour; on an indexed plot it is the LUT's nearest entry
      const fgRGB = o.blackFill ? 255 : 0;
      const fgs = rgb ? [fgRGB, fgRGB, fgRGB] : [bestIndex(lut2, fgRGB, fgRGB, fgRGB)];
      const bgs = rgb ? [255 - fgRGB, 255 - fgRGB, 255 - fgRGB] : [bestIndex(lut2, 255 - fgRGB, 255 - fgRGB, 255 - fgRGB)];
      const cal = ctx.cal, bd = ctx.bitDepth;
      const drawAxis = (x1, y1, x2, y2, label, offset, offX, offY, labelSide) => {
        let m = -(y2 - y1) / (x2 - x1);
        if (m === 0) m = .0001;
        const theta = Math.atan(-1 / m);
        const dy = -offX * jint(7 * Math.sin(theta)), dx = -offX * jint(7 * Math.cos(theta));
        x1 += offX * jint(offset * Math.cos(theta)); x2 += offX * jint(offset * Math.cos(theta));
        y1 += offY * jint(offset * Math.sin(theta)); y2 += offY * jint(offset * Math.sin(theta));
        planes.forEach((pl, k) => { const p = makePen(pl, WW, HH, fgs[k]); p.drawLine(x1, y1, x2, y2); p.drawLine(x1, y1, x1 + dx, y1 - dy); p.drawLine(x2, y2, x2 + dx, y2 - dy); });
        if (!label) return;
        const t = surfaceLabel(label, jint(Math.atan(m) / 2 / Math.PI * 360), o.blackFill);
        if (!t) return;
        const xl = jint((x1 + x2) / 2) - jint(t.w / 2) + offX * labelSide * jint(15 * Math.cos(theta));
        const yl = jint((y1 + y2) / 2) - jint(t.h / 2) + offY * labelSide * jint(15 * Math.sin(theta));
        // Blitter COPY_TRANSPARENT with the colour of the page (white, or black on a black fill) as the transparent index
        for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) {
          const dx2 = xl + x, dy2 = yl + y;
          if (dx2 < 0 || dy2 < 0 || dx2 >= WW || dy2 >= HH) continue;
          const s = t.data[y * t.w + x];
          // an RGB page compares the grey of the label with the page colour, then copies it as (s, s, s)
          if (s !== bgs[0]) planes.forEach((pl) => { pl[dy2 * WW + dx2] = s; });
        }
      };
      const h16 = fontHeight(12);
      let s = cal.valueUnit === 'Gray Value' ? '' : cal.valueUnit;
      drawAxis(jint(p1x), jint(p1y) - 255, jint(p1x), jint(p1y), s, 10, -1, 0, 1);
      let min, max;
      if (bd === 8) { min = 0; max = 255; } else { min = ctx.dmin; max = ctx.dmax; }
      s = javaDoubleText(Math.round(max * 10) / 10);
      let w = stringWidth(s, 12);
      planes.forEach((pl, k) => drawTextAA(pl, WW, HH, s, jint(p1x) - 18 - w, jint(p1y) - 255 + jint(h16 / 2), SP_FONT, fgs[k]));
      s = javaDoubleText(Math.round(min * 10) / 10);
      w = stringWidth(s, 12);
      planes.forEach((pl, k) => drawTextAA(pl, WW, HH, s, jint(p1x) - 18 - w, jint(p1y) + jint(h16 / 2), SP_FONT, fgs[k]));
      const unitsMatch = cal.unit === (cal.yUnit || cal.unit);
      const xunits = unitsMatch ? unitsOf(cal.unit) : unitsOf(cal.yUnit || cal.unit);
      s = javaDoubleText(Math.round(roi.h * cal.pixelHeight * 10) / 10) + ' ' + xunits;
      drawAxis(jint(p1x), jint(p1y), jint(p2x), jint(p2y), s, 10, -1, 1, 1);
      const yunits = unitsMatch ? unitsOf(cal.unit) : unitsOf(cal.unit);
      s = javaDoubleText(Math.round(roi.w * cal.pixelWidth * 10) / 10) + ' ' + yunits;
      drawAxis(jint(p2x), jint(p2y), jint(p3x), jint(p3y), s, 10, 1, -1, 1);
    }
    if (ctx.single) {
      // trimPlot(plot, ybase)
      const maxTrim = ybase;
      let trim = maxTrim - 5;
      outer: for (let y = 0; y < maxTrim - 5; y++) for (let x = 0; x < WW; x++) if (planes.some((pl) => pl[y * WW + x] !== pl[0])) { trim = y - 5; break outer; }
      if (trim > 10) { planes = planes.map((pl) => pl.slice(trim * WW)); HH -= trim; }
    }
    return { data: planes[0], planes, rgb, width: WW, height: HH, lut: lut2 };
  }

  /** ImageProcessor.convertToByte(true) of a plane with the display range: 8-bit stays. */
  function planeToByte(data, bd, dmin, dmax) { return bd === 8 ? data : toByteScaled(data, bd, dmin, dmax); }

  const SR = root.IJOpRegistry;
  if (SR && !SR.get('surfacePlot')) {
    SR.define('surfacePlot', {
      // IJ.setupDialog(img, 0): "Process all N images?" — a stack gives a stack of plots; RGB is refused ("Grayscale or pseudo-color image required")
      kind: 'newdoc', version: 1, stack: 'whole', rgb: false, bitDepths: [8, 16, 32], channels: 'one', roi: 'bounds',
      validate(p) { if (!p || !isFinite(p.polygon)) throw fail('IJ_BAD_ARGS', 'polygon'); },
      scratchBytes: (info, p) => info.width * info.height * 4 + (350 + 400) * (350 + 400) * 4 * (Array.isArray(p.planes) ? p.planes.length : 1),
      async run(view, p, roi, io) {
        const c = io.channel !== null && io.channel !== undefined ? io.channel : view.active;
        const ch = view.channels[c];
        if (!ch) throw fail('IJ_BAD_ARGS', 'channel');
        const W = view.width, H = view.height, bd = view.bitDepth;
        const disp = ch.display || { min: 0, max: 255, lut: null, invert: false };
        const bounds = roi ? io.roiMask(roi) : null;
        const rect = bounds && bounds.w > 0 && bounds.h > 0 ? { x: Math.max(0, bounds.x), y: Math.max(0, bounds.y), w: Math.min(W, bounds.x + bounds.w) - Math.max(0, bounds.x), h: Math.min(H, bounds.y + bounds.h) - Math.max(0, bounds.y) } : { x: 0, y: 0, w: W, h: H };
        const o = { polygon: Math.min(400, Math.max(10, jint(p.polygon))), wireframe: !!p.wireframe, shade: p.shade !== false, axis: p.axis !== false, whiteBackground: !!p.whiteBackground, blackFill: !!p.blackFill, oneToOne: !!p.oneToOne, smooth: p.smooth !== false };
        if (o.wireframe && !o.shade) o.blackFill = false;
        // IJLuts tables are interleaved (r, g, b per level); the plot code reads them planar (reds, greens, blues). The table the image shows is
        // the effective one: an inverting display reverses it (ImageJ: the processor's colour model is the inverted LUT).
        const planarOf = (t) => { const o2 = new Uint8Array(768); for (let i = 0; i < 256; i++) { o2[i] = t[3 * i]; o2[256 + i] = t[3 * i + 1]; o2[512 + i] = t[3 * i + 2]; } return o2; };
        const L = root.IJLuts;
        let eff = Uint8Array.from(L.get(disp.lut || 'Grays'));
        if (disp.invert) { const r2 = new Uint8Array(768); for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) r2[3 * i + k] = eff[3 * (255 - i) + k]; eff = r2; }
        const lutTable = planarOf(eff);
        // ImageProcessor.isInvertedLut: the first entry is brighter than the last
        const invertedLut = eff[0] + eff[1] + eff[2] > eff[765] + eff[766] + eff[767];
        const planeList = Array.isArray(p.planes) ? p.planes : null;
        const outs = [];
        let lutOut = null, dims = null;
        for (const pi of (planeList || [null])) {
          const src = pi === null || pi === undefined ? ch.data : ch.planes[pi];
          if (!src) throw fail('IJ_BAD_ARGS', 'planes');
          const r = await surfacePlot(planeToByte(src, bd, disp.min, disp.max), W, H, rect, o, {
            invertedLut, lut: lutTable, cal: Object.assign({ pixelWidth: 1, pixelHeight: 1, unit: 'pixel', valueUnit: 'Gray Value' }, p.calibration || {}),
            bitDepth: bd, dmin: disp.min, dmax: disp.max, single: !planeList || planeList.length === 1, check: io.check
          });
          outs.push(r.planes); lutOut = r.lut; dims = r;
          await io.tick(outs.length / (planeList ? planeList.length : 1), 'op.surfacePlot');
        }
        const calOut = { pixelWidth: 1, pixelHeight: 1, pixelDepth: 1, unit: 'pixel' };
        let res;
        if (dims.rgb) {
          // a colour LUT with Draw Axis: ip2.convertToRGB(), a 24-bit plot (three 8-bit planes)
          const names = [['Red', '#ff0000'], ['Green', '#00ff00'], ['Blue', '#0000ff']];
          res = { name: 'Surface Plot', width: dims.width, height: dims.height, bitDepth: 8, rgb: true, calibration: calOut,
            channels: names.map(([nm, color], k) => (planeList ? { name: nm, color, planes: outs.map((pl) => pl[k]) } : { name: nm, color, data: outs[0][k] })) };
        } else {
          // the plot's own table back to the interleaved layout of display.lut, as a name when IJLuts knows it (Grays for a plain 8-bit image)
          const il = new Uint8Array(768);
          for (let i = 0; i < 256; i++) { il[3 * i] = lutOut[i]; il[3 * i + 1] = lutOut[256 + i]; il[3 * i + 2] = lutOut[512 + i]; }
          const id = L.identify(il);
          const chOut = planeList ? { name: '', color: '#ffffff', planes: outs.map((pl) => pl[0]) } : { name: '', color: '#ffffff', data: outs[0][0] };
          chOut.display = { min: 0, max: 255, lut: id.lut, invert: !!id.invert };
          res = { name: 'Surface Plot', width: dims.width, height: dims.height, bitDepth: 8, calibration: calOut, channels: [chOut] };
        }
        if (planeList) { res.nZ = outs.length; res.nT = 1; res.hyperstack = false; }
        return [res];
      }
    });
  }

  // ================================================================================================
  // Image > Stacks > Tools > Plot XY Profile — ij.plugin.StackPlotter
  // ================================================================================================

  /**
   * One profile per plane of the stack along `along` ('c' | 'z' | 't', `length` planes, the other coordinates fixed at c, z, t), as
   * ProfilePlot(imp).getProfile() gives them, and the shared vertical scale: "double ymin = 0; double ymax = 0; … if (pPlot[i].getMin() < ymin) ymin = …".
   */
  function plotXYProfiles(view, p, ch) {
    const out = [];
    let ymin = 0, ymax = 0, step = 1;
    const nZ = view.nZ || 1;
    for (let i = 0; i < p.length; i++) {
      let data;
      if (p.along === 'c') data = view.channels[i].data;
      else {
        const pi = p.along === 'z' ? p.t * nZ + i : p.along === 't' ? i * nZ + p.z : p.t * nZ + p.z;
        data = view.channels[ch].planes[pi];
      }
      const r = profile({ data, width: view.width, height: view.height }, p.roi, { interpolate: p.interpolate !== false, vertical: false, calibration: p.calibration });
      const v = Array.from(r.values);
      if (i === 0) step = r.step;
      let mn = v[0], mx = v[0];
      for (let k = 1; k < v.length; k++) { const q = v[k]; if (q < mn) mn = q; else if (q > mx) mx = q; }
      if (mn < ymin) ymin = mn;
      if (mx > ymax) ymax = mx;
      out.push(v);
    }
    return { profiles: out, step, ymin, ymax };
  }

  /** A plain picture of a profile when the page has no canvas to draw the plot window's way: a frame, the curve in the range [yRange | data]. */
  function rasterProfile(x, y, yRange, W, H) {
    const out = new Uint8Array(W * H).fill(255);
    const L = 60, R = 12, T = 12, B = 40, pw = W - L - R, ph = H - T - B;
    const pen = makePen(out, W, H, 0);
    pen.moveTo(L, T); pen.lineTo(L + pw, T); pen.lineTo(L + pw, T + ph); pen.lineTo(L, T + ph); pen.lineTo(L, T);
    let lo, hi;
    if (yRange) { lo = yRange[0]; hi = yRange[1]; } else { lo = Infinity; hi = -Infinity; for (const v of y) { if (v < lo) lo = v; if (v > hi) hi = v; } }
    if (!(hi > lo)) hi = lo + 1;
    const x0 = x.length ? x[0] : 0, x1 = x.length ? x[x.length - 1] : 1, dx = x1 > x0 ? x1 - x0 : 1;
    for (let i = 0; i < y.length; i++) {
      const px = L + jround((x[i] - x0) / dx * pw), py = T + ph - jround((y[i] - lo) / (hi - lo) * ph);
      if (i === 0) pen.moveTo(px, py); else pen.lineTo(px, py);
    }
    return out;
  }

  const XR = root.IJOpRegistry;
  if (XR && !XR.get('plotXYProfiles')) {
    XR.define('plotXYProfiles', {
      // StackPlotter reads every plane of the stack: the view carries them all, the selection travels in the parameters
      kind: 'compute', version: 1, stack: 'whole', rgb: 'gray', channels: 'one', roi: 'ignore', bitDepths: [8, 16, 32],
      validate(p) {
        if (!p || !p.roi || ['line', 'polyline', 'rect'].indexOf(p.roi.type) < 0) throw fail('IJ_BAD_ROI', 'a line or a rectangle is needed');
        if (['c', 'z', 't'].indexOf(p.along) < 0 || !Number.isInteger(p.length) || p.length < 1) throw fail('IJ_BAD_ARGS', 'along');
      },
      scratchBytes: (info, p) => (p ? p.length : 1) * info.width * 16,
      run(view, p, roi, io) {
        const c = io.channel !== null && io.channel !== undefined ? io.channel : view.active;
        return plotXYProfiles(view, p, c);
      }
    });
  }

  root.IJAna = {
    stackHistogram, d2s, d2sSig, histNumber, cellString, parseRange, parseDouble, particleSettings, sizeText, circText, invertY, INVERT_Y_KEYS, sortOrder, rankMatches, searchWords,
    profile, rectProfile, lineNearest, irregularProfile, histogramStats, drawEllipse, drawPolygon, lineTo, analysisOptions, SHOW_KINDS,
    gelGeometry, gelPlot, gelLabel, gelDrawLine, gelPeakArea, shortTitle, stringWidth, fontHeight, lineGraph, rank, surfacePlot, blurMore8, rotate8, plotXYProfiles, rasterProfile
  };
})(typeof self !== 'undefined' ? self : globalThis);
