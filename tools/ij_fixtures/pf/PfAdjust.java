import ij.*;
import ij.gui.*;
import ij.plugin.LutLoader;
import ij.plugin.frame.PfAdjustCA;
import ij.plugin.frame.PfAdjustCT;
import ij.plugin.PfAdjustLut;
import ij.process.*;
import java.nio.file.*;
import java.util.*;

/**
 * Lane adjust of package PF (Window/Level, Color Balance, Color Threshold, Edit LUT). Writes tests/fixtures/ij-pf/adjust/*.json from the real
 * ImageJ 1.54p classes (needs a desktop session: the three are windows). Usage: PfAdjust <out-dir>
 */
public final class PfAdjust {
    static Object u8(byte[] a) {
        if (a.length <= 256) { int[] r = new int[a.length]; for (int i = 0; i < r.length; i++) r[i] = a[i] & 255; return r; }
        return J.b64(a, "u8", a.length);
    }
    static Object bytesOf(Object o) {
        if (o instanceof byte[]) return u8((byte[]) o);
        if (o instanceof Map) { LinkedHashMap<String, Object> m = new LinkedHashMap<>(); for (Map.Entry<?, ?> e : ((Map<?, ?>) o).entrySet()) m.put((String) e.getKey(), bytesOf(e.getValue())); return m; }
        if (o instanceof List) { List<Object> l = new ArrayList<>(); for (Object x : (List<?>) o) l.add(bytesOf(x)); return l; }
        if (o instanceof Object[]) { Object[] a = (Object[]) o; Object[] r = new Object[a.length]; for (int i = 0; i < a.length; i++) r[i] = bytesOf(a[i]); return r; }
        return o;
    }

    /** A seeded RGB picture: dark noisy tissue background, five coloured blobs, a gradient strip. */
    static ColorProcessor rgb(int w, int h, long seed) {
        Random rnd = new Random(seed);
        int[] px = new int[w * h];
        int[][] cols = { {200, 40, 30}, {40, 190, 60}, {50, 60, 210}, {220, 200, 40}, {40, 200, 210}, {200, 60, 200} };
        double[][] blob = new double[6][3];
        for (int k = 0; k < 6; k++) { blob[k][0] = rnd.nextDouble() * w; blob[k][1] = rnd.nextDouble() * h; blob[k][2] = 3 + rnd.nextDouble() * 6; }
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int r = 30 + rnd.nextInt(40), g = 25 + rnd.nextInt(40), b = 20 + rnd.nextInt(40);
            for (int k = 0; k < 6; k++) {
                double d = Math.hypot(x - blob[k][0], y - blob[k][1]);
                if (d < blob[k][2]) {
                    double f = 1.0 - d / blob[k][2] * 0.5;
                    r = (int) (cols[k][0] * f) + rnd.nextInt(20); g = (int) (cols[k][1] * f) + rnd.nextInt(20); b = (int) (cols[k][2] * f) + rnd.nextInt(20);
                }
            }
            if (y >= h - 3) { r = x * 255 / (w - 1); g = 255 - r; b = (x * 7) & 255; }
            px[y * w + x] = 0xff000000 | (Math.min(255, r) << 16) | (Math.min(255, g) << 8) | Math.min(255, b);
        }
        return new ColorProcessor(w, h, px);
    }
    static Map<String, Object> rgbImage(ColorProcessor cp) {
        int[] px = (int[]) cp.getPixels();
        byte[] r = new byte[px.length], g = new byte[px.length], b = new byte[px.length];
        for (int i = 0; i < px.length; i++) { r[i] = (byte) (px[i] >> 16); g[i] = (byte) (px[i] >> 8); b[i] = (byte) px[i]; }
        return J.o("width", cp.getWidth(), "height", cp.getHeight(), "r", u8(r), "g", u8(g), "b", u8(b));
    }

    static ImageProcessor gray(int bits, int w, int h, double lo, double hi, long seed) {
        Random rnd = new Random(seed);
        ImageProcessor ip = bits == 8 ? new ByteProcessor(w, h) : bits == 16 ? new ShortProcessor(w, h) : new FloatProcessor(w, h);
        for (int i = 0; i < w * h; i++) {
            double t = (i % w) / (double) (w - 1) * 0.6 + rnd.nextDouble() * 0.4;
            double v = lo + (hi - lo) * t;
            if (i == 0) v = lo; if (i == 1) v = hi;
            if (bits == 32) ip.setf(i, (float) v); else ip.set(i, (int) Math.round(v));
        }
        return ip;
    }

    static void write(Path out, String name, Fx f) { Fx.root = out; f.write(); }

    static void contrast(Path out) throws Exception {
        List<Object> cases = new ArrayList<>();
        Object[][] imgs = {
            { "u8_full", 8, 0.0, 255.0 }, { "u8_narrow", 8, 40.0, 180.0 }, { "u16_3663", 16, 100.0, 3763.0 }, { "u16_400", 16, 500.0, 900.0 },
            { "u16_1000", 16, 0.0, 1000.0 }, { "u16_full", 16, 0.0, 65535.0 }, { "u16_900", 16, 10.0, 910.0 }, { "f32", 32, -50.5, 300.25 }, { "f32_small", 32, 0.0, 0.5 }
        };
        for (Object[] im : imgs) {
            int bits = (Integer) im[1];
            ImageProcessor ip0 = gray(bits, 16, 16, (Double) im[2], (Double) im[3], 5);
            List<Object[]> steps = new ArrayList<>();
            for (String a : new String[] { "brightness", "contrast" }) for (Object v : new Object[] { 0, 1, 77, "mid", "midp1", "top-1", "top" }) steps.add(new Object[] { a, v });
            for (String a : new String[] { "min", "max" }) for (Object v : new Object[] { 0, 10, 100, "mid", "top-1" }) steps.add(new Object[] { a, v });
            steps.add(new Object[] { "contrast", "midm5" }); steps.add(new Object[] { "brightness", "midm5" });
            steps.add(new Object[] { "auto" }); steps.add(new Object[] { "auto" }); steps.add(new Object[] { "auto" }); steps.add(new Object[] { "auto" });
            steps.add(new Object[] { "contrast", "midp1" }); steps.add(new Object[] { "contrast", "mid" });
            steps.add(new Object[] { "reset" });
            steps.add(new Object[] { "min", 50 }); steps.add(new Object[] { "max", 20 });
            LinkedHashMap<String, Object> c = new LinkedHashMap<>();
            c.put("name", im[0]); c.put("bitDepth", bits); c.put("width", 16); c.put("height", 16);
            if (bits == 32) { float[] f = (float[]) ip0.getPixels(); c.put("data", J.b64(floatBytes(f), "f32", f.length)); }
            else if (bits == 16) { short[] s = (short[]) ip0.getPixels(); c.put("data", J.b64(shortBytes(s), "u16", s.length)); }
            else c.put("data", u8((byte[]) ip0.getPixels()));
            LinkedHashMap<String, Object> modes = new LinkedHashMap<>();
            for (String arg : new String[] { "wl", "" }) {
                ImagePlus imp = new ImagePlus(String.valueOf(im[0]), ip0.duplicate());
                modes.put(arg.isEmpty() ? "bc" : arg, PfAdjustCA.run(arg, imp, steps));
            }
            List<Object> sl = new ArrayList<>();
            for (Object[] s : steps) sl.add(s);
            c.put("steps", sl); c.put("modes", modes);
            cases.add(c);
        }
        write(out, "ca_arith", new Fx("adjust", "ca_arith", "contrastAdjuster").call("ij.plugin.frame.ContrastAdjuster (package-private members driven in its package)").put("cases", cases));
    }

    static byte[] floatBytes(float[] a) { java.nio.ByteBuffer bb = java.nio.ByteBuffer.allocate(a.length * 4).order(java.nio.ByteOrder.LITTLE_ENDIAN); for (float f : a) bb.putFloat(f); return bb.array(); }
    static byte[] shortBytes(short[] a) { java.nio.ByteBuffer bb = java.nio.ByteBuffer.allocate(a.length * 2).order(java.nio.ByteOrder.LITTLE_ENDIAN); for (short s : a) bb.putShort(s); return bb.array(); }

    static void balance(Path out) throws Exception {
        ColorProcessor src = rgb(40, 30, 11);
        List<Object> cases = new ArrayList<>();
        double[][] ranges = { {0, 255}, {20, 200}, {50, 120}, {0, 100}, {100, 255}, {30.5, 180.25}, {10, 10.5}, {128, 128}, {200, 100}, {-20, 300}, {0.4, 254.6}, {64, 192} };
        int[] channels = { 4, 2, 1, 3, 5, 6, 7 };
        for (int ch : channels) for (double[] r : ranges) {
            ColorProcessor cp = (ColorProcessor) src.duplicate();
            cp.snapshot();
            cp.setMinAndMax(r[0], r[1], ch);
            cases.add(J.o("channels", ch, "min", r[0], "max", r[1], "output", rgbImage(cp)));
        }
        // reset: ip.reset() restores the snapshot; a second adjustment starts from the snapshot, not from the first result
        ColorProcessor cp = (ColorProcessor) src.duplicate(); cp.snapshot();
        cp.setMinAndMax(40, 160, 4); cp.setMinAndMax(60, 200, 2);
        Map<String, Object> chained = J.o("steps", new Object[] { new double[] { 40, 160, 4 }, new double[] { 60, 200, 2 } }, "output", rgbImage(cp));
        write(out, "rgb_balance", new Fx("adjust", "rgb_balance", "rgbBalance").call("ColorProcessor.setMinAndMax(min, max, channels) after snapshot()").put("input", rgbImage(src)).put("cases", cases).put("chained", chained));
    }

    static List<Object[]> script(Object[]... s) { return new ArrayList<>(Arrays.asList(s)); }

    static void colorThreshold(Path out) throws Exception {
        ColorProcessor src = rgb(36, 28, 21);
        List<Object> runs = new ArrayList<>();
        for (boolean bb : new boolean[] { true, false }) {
            List<Object[]> sc = new ArrayList<>();
            for (int sp = 0; sp < 4; sp++) {
                sc.add(new Object[] { "space", sp }); sc.add(new Object[] { "apply" });
                for (String m : new String[] { "Default", "Huang", "Intermodes", "IsoData", "IJ_IsoData", "Li", "MaxEntropy", "Mean", "MinError", "Minimum", "Moments", "Otsu", "Percentile", "RenyiEntropy", "Shanbhag", "Triangle", "Yen" }) {
                    sc.add(new Object[] { "method", m }); sc.add(new Object[] { "apply" });
                }
                sc.add(new Object[] { "dark", false }); sc.add(new Object[] { "apply" });
                sc.add(new Object[] { "method", "Otsu" }); sc.add(new Object[] { "apply" });
                sc.add(new Object[] { "dark", true }); sc.add(new Object[] { "apply" });
                for (int md = 0; md < 4; md++) { sc.add(new Object[] { "mode", md }); }
                sc.add(new Object[] { "mode", 0 });
                boolean[] t = { true, false };
                int k = 0;
                for (boolean h : t) for (boolean s : t) for (boolean b : t) {
                    sc.add(new Object[] { "pass", h, s, b });
                    int base = 20 + 7 * k++;
                    sc.add(new Object[] { "ranges", base, base + 90, 10 + k * 5, 200, 30, 60 + k * 20 });
                    sc.add(new Object[] { "apply" });
                }
                sc.add(new Object[] { "macro" });
            }
            ImagePlus imp = new ImagePlus("ct", src.duplicate());
            LinkedHashMap<String, Object> r = new LinkedHashMap<>();
            r.put("blackBackground", bb); r.put("kind", "walk"); r.put("input", rgbImage(src));
            r.put("script", bytesOf(sc.toArray()));
            r.put("steps", bytesOf(PfAdjustCT.run(imp, bb, sc)));
            runs.add(r);
        }
        // sample and select, each colour space, rect and oval
        for (int sp = 0; sp < 4; sp++) for (boolean oval : new boolean[] { false, true }) {
            Roi roi = oval ? new OvalRoi(6, 4, 14, 11) : new Roi(10, 8, 12, 9);
            List<Object[]> sc = new ArrayList<>();
            sc.add(new Object[] { "space", sp });
            sc.add(new Object[] { "roi", roi }); sc.add(new Object[] { "sample" });
            sc.add(new Object[] { "select" });
            ImagePlus imp = new ImagePlus("ct", src.duplicate());
            LinkedHashMap<String, Object> r = new LinkedHashMap<>();
            r.put("blackBackground", true); r.put("kind", "sample"); r.put("space", sp); r.put("roi", J.o("type", oval ? "oval" : "rect", "x", roi.getBounds().x, "y", roi.getBounds().y, "w", roi.getBounds().width, "h", roi.getBounds().height));
            r.put("input", rgbImage(src));
            List<Object[]> scr = new ArrayList<>();
            scr.add(new Object[] { "space", sp }); scr.add(new Object[] { "roi" }); scr.add(new Object[] { "sample" }); scr.add(new Object[] { "select" });
            r.put("script", bytesOf(scr.toArray()));
            r.put("steps", bytesOf(PfAdjustCT.run(imp, true, sc)));
            runs.add(r);
        }
        write(out, "color_threshold", new Fx("adjust", "color_threshold", "colorThreshold").call("ij.plugin.frame.ColorThresholder driven through its listeners").put("runs", runs));
    }

    static void lut(Path out) throws Exception {
        List<Object> runs = new ArrayList<>();
        String[] luts = { "grays", "fire", "ice", "spectrum" };
        for (String name : luts) {
            ByteProcessor bp = new ByteProcessor(16, 16);
            for (int i = 0; i < 256; i++) bp.set(i, i);
            bp.setColorModel(LutLoader.getLut(name));
            List<Object[]> sc = script(
                new Object[] { "ramp", 10, 40, 0xff0000, 0x0000ff }, new Object[] { "ramp", 100, 100, 0x00ff00 }, new Object[] { "ramp", 200, 150, 0xffff00, 0x00ffff },
                new Object[] { "ramp", 250, 300, 0x808080, 0x101010 }, new Object[] { "invert" }, new Object[] { "resize", 64, "Interpolation" },
                new Object[] { "resize", 200, "Replication" }, new Object[] { "resize", 100, "Spline Fitting" }, new Object[] { "resize", 256, "Interpolation" },
                new Object[] { "resize", 10, "Replication" }, new Object[] { "resize", 128, "Spline Fitting" }, new Object[] { "cancel" });
            ImagePlus imp = new ImagePlus("l", bp);
            LinkedHashMap<String, Object> r = new LinkedHashMap<>();
            r.put("lut", name); r.put("script", bytesOf(sc.toArray()));
            r.put("steps", bytesOf(PfAdjustLut.run(imp, sc)));
            runs.add(r);
        }
        write(out, "lut_editor", new Fx("adjust", "lut_editor", "lutEditor").call("ij.plugin.ColorPanel (LUT_Editor) driven through its methods").put("runs", runs));
    }

    public static void main(String[] a) throws Exception {
        Path out = Paths.get(a[0]).getParent();
        Path dirParent = Paths.get(a[0]);
        Fx.root = dirParent;
        String[] which = a.length > 1 ? Arrays.copyOfRange(a, 1, a.length) : new String[] { "ca", "balance", "ct", "lut" };
        Set<String> w = new HashSet<>(Arrays.asList(which));
        if (w.contains("ca")) contrast(dirParent);
        if (w.contains("balance")) balance(dirParent);
        if (w.contains("ct")) colorThreshold(dirParent);
        if (w.contains("lut")) lut(dirParent);
        System.out.println("written: " + Fx.written);
        System.exit(0);
    }
}
