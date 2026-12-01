import ij.*;
import ij.gui.*;
import ij.measure.*;
import ij.plugin.*;
import ij.plugin.filter.*;
import ij.process.*;
import java.lang.reflect.*;
import java.nio.file.*;
import java.util.*;

/**
 * Package PF, lane fft: ImageJ 1.54p goldens for FD Math, Custom Filter, Make Circular Selection, Redisplay Power Spectrum,
 * Show Circular Masks, the complex Fourier output of FFT Options and the inverse of a complex stack.
 * The numerics are the jar's own (FHT, FFTMath.doMath, FFTCustomFilter.run, FFT.run, RankFilters.showMasks, OvalRoi); only the
 * dialogs are skipped (their static fields are set by reflection). Needs a desktop session (a few of them open ImageWindows).
 * Local only, never CI.  Usage: PfFftMain <outDir ending in ij-pf>
 */
public class PfFftMain {
    public static void main(String[] args) throws Exception {
        final Throwable[] err = new Throwable[1];
        Thread t = new Thread(() -> { try { work(args); } catch (Throwable e) { err[0] = e; } }, "Run$_fixtures");
        t.start();
        t.join();
        if (err[0] != null) { err[0].printStackTrace(); System.exit(1); }
        System.out.println("fixtures written: " + Fx.written.size());
        System.exit(0);
    }

    static void work(String[] args) throws Exception {
        Locale.setDefault(Locale.ROOT);
        new ij.ImageJ(ij.ImageJ.NO_SHOW);
        Prefs.blackBackground = true;
        Fx.root = Paths.get(args[0]).toAbsolutePath().normalize();
        math();
        mathRgb();
        custom();
        customRgb();
        fftRgb();
        redisplay();
        complex();
        circle();
        masks();
    }

    static ImageProcessor img(int bits, int w, int h, long seed) { return Gen.tex(bits, w, h, seed); }

    static Map<String, Object> cal(Calibration c) {
        return J.o("pixelWidth", c.pixelWidth, "pixelHeight", c.pixelHeight, "pixelDepth", c.pixelDepth, "unit", c.getUnit(), "scaled", c.scaled());
    }

    static void closeAll() {
        int[] ids = WindowManager.getIDList();
        if (ids == null) return;
        for (int id : ids) { ImagePlus i = WindowManager.getImage(id); if (i != null) { i.changes = false; i.close(); } }
    }

    // ---------------------------------------------------------------- FD Math
    static final String[] OPS = {"Correlate", "Convolve", "Deconvolve"};

    /** FFTMath.doMath(imp1, imp2) with the dialog's static fields set; returns the image it shows. */
    static ImagePlus doMath(ImagePlus a, ImagePlus b, int op, boolean inverse, String title) throws Exception {
        for (Object[] kv : new Object[][]{{"operation", op}, {"doInverse", inverse}, {"title", title}}) {
            Field f = FFTMath.class.getDeclaredField((String) kv[0]);
            f.setAccessible(true);
            f.set(null, kv[1]);
        }
        closeAll();
        new FFTMath().doMath(a, b);
        ImagePlus out = WindowManager.getImage(title);
        if (out == null) throw new IllegalStateException("no result image " + title);
        return out;
    }

    /** One operand: kind "img" (a plain square power-of-2 image) or "fft" (the FFT window of `source`, which carries the FHT). */
    static ImagePlus operand(Map<String, Object> desc, String kind, ImageProcessor src, String title) {
        ImagePlus imp = Gen.imp(title, src.duplicate());
        desc.put("kind", kind);
        desc.put("source", J.image(src));
        if (kind.equals("fft")) return FFT.forward(imp);   // "FFT of <title>", property FHT set
        return imp;
    }

    static void math() throws Exception {
        List<Object> cases = new ArrayList<>();
        Object[][] sets = {
            // name, kind1, bits1, w1, h1, seed1, kind2, bits2, w2, h2, seed2
            {"img8_img8_16", "img", 8, 16, 16, 11L, "img", 8, 16, 16, 12L},
            {"img16_img16_16", "img", 16, 16, 16, 13L, "img", 16, 16, 16, 14L},
            {"img32_img32_32", "img", 32, 32, 32, 15L, "img", 32, 32, 32, 16L},
            {"img8_img32_16", "img", 8, 16, 16, 17L, "img", 32, 16, 16, 18L},
            {"fft8_img8_32", "fft", 8, 20, 12, 19L, "img", 8, 32, 32, 20L},
            {"fft32_fft16_32", "fft", 32, 30, 30, 21L, "fft", 16, 24, 24, 22L},
            {"same_img16_16", "img", 16, 16, 16, 23L, "same", 16, 16, 16, 23L},
        };
        for (Object[] s : sets) {
            for (int op = 0; op < 3; op++) for (int inv = 1; inv >= 0; inv--) {
                Map<String, Object> d1 = new LinkedHashMap<>(), d2 = new LinkedHashMap<>();
                ImageProcessor p1 = img((Integer) s[2], (Integer) s[3], (Integer) s[4], (Long) s[5]);
                ImagePlus a = operand(d1, (String) s[1], p1, "a");
                ImagePlus b;
                if (s[6].equals("same")) { b = a; d2.put("kind", "same"); }
                else b = operand(d2, (String) s[6], img((Integer) s[7], (Integer) s[8], (Integer) s[9], (Long) s[10]), "b");
                ImagePlus out = doMath(a, b, op, inv == 1, "Result");
                Map<String, Object> c = J.o("name", s[0], "operation", OPS[op], "inverse", inv == 1, "operand1", d1, "operand2", d2,
                    "bitDepth", out.getBitDepth(), "output", J.image(out.getProcessor()),
                    "displayMin", out.getProcessor().getMin(), "displayMax", out.getProcessor().getMax());
                if (inv == 0) {
                    FHT fht = (FHT) out.getProperty("FHT");
                    c.put("quadrantSwapNeeded", fht.quadrantSwapNeeded);
                    c.put("inverseOfResult", J.image(FFT.inverse(out).getProcessor()));   // 32-bit: showOutput=false
                }
                cases.add(c);
            }
        }
        // calibration rules: Calibration cal3 = cal1.scaled() ? cal1 : cal2; two different scaled ones -> none
        List<Object> cal = new ArrayList<>();
        double[][] pw = {{0.5, 1}, {1, 0.25}, {0.5, 0.25}, {0.5, 0.5}, {1, 1}};
        for (double[] p : pw) {
            ImagePlus a = Gen.imp("a", img(8, 16, 16, 31)), b = Gen.imp("b", img(8, 16, 16, 32));
            if (p[0] != 1) { a.getCalibration().pixelWidth = p[0]; a.getCalibration().pixelHeight = p[0]; a.getCalibration().setUnit("um"); }
            if (p[1] != 1) { b.getCalibration().pixelWidth = p[1]; b.getCalibration().pixelHeight = p[1]; b.getCalibration().setUnit("um"); }
            ImagePlus out = doMath(a, b, 0, true, "Result");
            cal.add(J.o("cal1", cal(a.getCalibration()), "cal2", cal(b.getCalibration()), "result", cal(out.getCalibration())));
        }
        // a stack operand uses the current slice; the title of the result when "Result" exists is a unique name (dialog default)
        closeAll();
        new Fx("fft", "fdmath", "fdMath")
            .call("FFTMath.doMath(imp1, imp2): FHT of an image carrying the property FHT, else new FHT(ip).transform(); conjugateMultiply / multiply / divide; inverseTransform + swapQuadrants + resetMinAndMax, or getPowerSpectrum().convertToFloat() with quadrantSwapNeeded")
            .put("cases", cases).put("calibration", cal).write();
    }

    // ---------------------------------------------------------------- Custom Filter
    static ImageProcessor filterImage(String kind, int bits) {
        int n = 40;
        if (kind.equals("disc")) {   // a low-pass disc
            ByteProcessor b = new ByteProcessor(n, n);
            for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) b.set(x, y, (x - n / 2) * (x - n / 2) + (y - n / 2) * (y - n / 2) <= 100 ? 255 : 30);
            if (bits == 8) return b;
            return bits == 16 ? b.convertToShort(false) : b.convertToFloat();
        }
        if (kind.equals("ramp")) {   // 16 / 32-bit values far from 0..255: the display range scales them
            if (bits == 16) { ShortProcessor s = new ShortProcessor(n, n); for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) s.set(x, y, 1000 + 40 * x + 3 * y); return s; }
            FloatProcessor f = new FloatProcessor(n, n);
            for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) f.setf(x, y, (float) (0.2 + 0.8 * Math.exp(-((x - 20) * (x - 20) + (y - 20) * (y - 20)) / 60.0)));
            return f;
        }
        // "match": same size as the padded image (64 x 64) so no resize happens
        ByteProcessor b = new ByteProcessor(64, 64);
        for (int y = 0; y < 64; y++) for (int x = 0; x < 64; x++) b.set(x, y, (x - 32) * (x - 32) + (y - 32) * (y - 32) <= 400 ? 255 : 0);
        return b;
    }

    /** What FFTCustomFilter.getFilter does after the dialog: processor of the chosen image, converted to 8 bits unless float. */
    static ImageProcessor chosenFilter(ImageProcessor fip) {
        ImageProcessor f = Gen.imp("filter", fip.duplicate()).getProcessor();
        if (f.getBitDepth() != 32) f = f.convertToByte(true);
        return f;
    }

    static void customCase(List<Object> cases, String name, int bits, int w, int h, int stack, boolean processStack, Roi roi, String fkind, int fbits) throws Exception {
        FFTCustomFilter p = new FFTCustomFilter();
        ImagePlus imp;
        List<Object> inputs = new ArrayList<>();
        if (stack > 1) {
            ImageStack st = new ImageStack(w, h);
            for (int i = 0; i < stack; i++) { ImageProcessor ip = img(bits, w, h, 400 + i * 7 + w); st.addSlice("s" + (i + 1), ip); inputs.add(J.image(ip)); }
            imp = new ImagePlus("src", st);
        } else {
            ImageProcessor ip = img(bits, w, h, 500 + w + h);
            imp = new ImagePlus("src", ip.duplicate());
            inputs.add(J.image(ip));
        }
        if (roi != null) imp.setRoi(roi);
        ImageProcessor fip = filterImage(fkind, fbits);
        Gen.set(p, "imp", imp);
        Gen.set(p, "stackSize", imp.getStackSize());
        Gen.set(p, "filter", chosenFilter(fip));
        Gen.set(p, "processStack", processStack);
        // PlugInFilterRunner: one image -> the current slice; DOES_STACKS -> every slice, each with the selection set
        if (processStack && stack > 1) {
            ImageStack st = imp.getStack();
            for (int i = 1; i <= st.size(); i++) {
                ImageProcessor ip = st.getProcessor(i);
                if (roi != null && roi.isArea()) ip.setRoi(roi);
                p.run(ip);
            }
        } else {
            ImageProcessor ip = imp.getProcessor();
            if (roi != null && roi.isArea()) ip.setRoi(roi);
            p.run(ip);
        }
        imp.getProcessor().resetRoi();
        List<Object> outs = new ArrayList<>();
        for (int i = 1; i <= imp.getStackSize(); i++) outs.add(J.image(imp.getStack().getProcessor(i)));
        Map<String, Object> c = J.o("name", name, "bitDepth", bits, "width", w, "height", h, "stack", stack, "processStack", processStack,
            "filter", J.o("kind", fkind, "bitDepth", fbits, "image", J.image(fip)), "inputs", inputs, "outputs", outs,
            "displayMin", imp.getProcessor().getMin(), "displayMax", imp.getProcessor().getMax());
        if (roi != null) c.put("roi", J.roi(roi));
        cases.add(c);
    }

    static void custom() throws Exception {
        List<Object> cases = new ArrayList<>();
        for (int bits : new int[]{8, 16, 32}) {
            customCase(cases, "disc8_" + bits, bits, 20, 12, 1, false, null, "disc", 8);
            customCase(cases, "square_" + bits, bits, 30, 30, 1, false, null, "disc", 8);
            customCase(cases, "match_" + bits, bits, 37, 29, 1, false, null, "match", 8);
        }
        customCase(cases, "ramp16_8", 8, 24, 20, 1, false, null, "ramp", 16);
        customCase(cases, "ramp32_8", 8, 24, 20, 1, false, null, "ramp", 32);
        customCase(cases, "ramp32_16", 16, 24, 20, 1, false, null, "ramp", 32);
        customCase(cases, "disc32_32", 32, 24, 20, 1, false, null, "disc", 32);
        customCase(cases, "stack_all_8", 8, 24, 20, 3, true, null, "disc", 8);
        customCase(cases, "stack_all_16", 16, 24, 20, 3, true, null, "disc", 8);
        customCase(cases, "stack_all_32", 32, 24, 20, 3, true, null, "disc", 8);
        customCase(cases, "stack_one_8", 8, 24, 20, 3, false, null, "disc", 8);
        customCase(cases, "rect_8", 8, 40, 30, 1, false, new Roi(5, 4, 20, 14), "disc", 8);
        customCase(cases, "rect_32", 32, 40, 30, 1, false, new Roi(5, 4, 20, 14), "disc", 8);
        customCase(cases, "oval_16", 16, 40, 30, 1, false, new OvalRoi(6, 5, 22, 18), "disc", 8);
        new Fx("fft", "custom", "fftCustom")
            .call("FFTCustomFilter.run(ip) per slice (setup()'s dialog skipped: imp, stackSize, filter set by reflection as getFilter() leaves them); outputs = the processed planes, display = imp.getProcessor() min / max")
            .put("cases", cases).write();
    }


    // ---------------------------------------------------------------- RGB images
    static ColorProcessor rgbImage(int w, int h, long seed) {
        byte[][] p = new byte[3][];
        for (int k = 0; k < 3; k++) p[k] = (byte[]) img(8, w, h, seed + 17 * k).getPixels();
        ColorProcessor cp = new ColorProcessor(w, h);
        cp.setRGB(p[0], p[1], p[2]);
        return cp;
    }

    /** An RGB image as its three 8-bit planes. */
    static Map<String, Object> rgbJ(ColorProcessor cp) {
        int n = cp.getWidth() * cp.getHeight();
        byte[] r = new byte[n], g = new byte[n], b = new byte[n];
        cp.getRGB(r, g, b);
        int w = cp.getWidth(), h = cp.getHeight();
        return J.o("width", w, "height", h, "bitDepth", 24,
            "planes", new Object[]{J.image(new ByteProcessor(w, h, r, null)), J.image(new ByteProcessor(w, h, g, null)), J.image(new ByteProcessor(w, h, b, null))});
    }

    /** FD Math with RGB operands: FHT(ip) = ip.convertToFloat() = the grey value of the RGB image. */
    static void mathRgb() throws Exception {
        List<Object> cases = new ArrayList<>();
        for (int op = 0; op < 3; op++) for (int inv = 1; inv >= 0; inv--) {
            if (inv == 0 && op != 1) continue;
            ColorProcessor a = rgbImage(16, 16, 900 + op);
            ColorProcessor b = rgbImage(16, 16, 950 + op);
            ImagePlus out = doMath(Gen.imp("a", a.duplicate()), Gen.imp("b", b.duplicate()), op, inv == 1, "Result");
            cases.add(J.o("name", "rgb_rgb", "operation", OPS[op], "inverse", inv == 1, "operand1", J.o("rgb", rgbJ(a)), "operand2", J.o("rgb", rgbJ(b)),
                "output", J.image(out.getProcessor()), "displayMin", out.getProcessor().getMin(), "displayMax", out.getProcessor().getMax()));
        }
        for (int op = 0; op < 3; op++) {
            ColorProcessor a = rgbImage(16, 16, 970 + op);
            ImageProcessor b = img(8, 16, 16, 990 + op);
            ImagePlus out = doMath(Gen.imp("a", a.duplicate()), Gen.imp("b", b.duplicate()), op, true, "Result");
            cases.add(J.o("name", "rgb_gray", "operation", OPS[op], "inverse", true, "operand1", J.o("rgb", rgbJ(a)), "operand2", J.o("source", J.image(b)),
                "output", J.image(out.getProcessor()), "displayMin", out.getProcessor().getMin(), "displayMax", out.getProcessor().getMax()));
        }
        closeAll();
        new Fx("fft", "fdmath_rgb", "fdMath").call("FFTMath.doMath(imp1, imp2) with ColorProcessor operands: new FHT(ip) = ip.convertToFloat() (the grey value)").put("cases", cases).write();
    }

    /** Custom Filter on RGB images through the real command (IJ.run, so PlugInFilterRunner's snapshot and the contrast stretch are the jar's own). */
    static void customRgb() throws Exception {
        List<Object> cases = new ArrayList<>();
        Object[][] sets = {{"rgb_20x12", 20, 12, 1, "disc"}, {"rgb_32x32", 32, 32, 1, "disc"}, {"rgb_stack_all", 24, 20, 3, "disc"}, {"rgb_stack_one", 24, 20, 3, "disc1"}};
        for (Object[] s : sets) {
            int w = (Integer) s[1], h = (Integer) s[2], n = (Integer) s[3];
            boolean all = !((String) s[4]).equals("disc1");
            closeAll();
            List<Object> inputs = new ArrayList<>();
            ImagePlus imp;
            if (n > 1) {
                ImageStack st = new ImageStack(w, h);
                for (int i = 0; i < n; i++) { ColorProcessor cp = rgbImage(w, h, 1100 + 5 * i + w); st.addSlice("s" + (i + 1), cp); inputs.add(rgbJ(cp)); }
                imp = new ImagePlus("src", st);
            } else {
                ColorProcessor cp = rgbImage(w, h, 1100 + w);
                inputs.add(rgbJ(cp));
                imp = new ImagePlus("src", cp.duplicate());
            }
            ImagePlus flt = new ImagePlus("flt", filterImage("disc", 8).duplicate());
            flt.show();
            imp.show();
            IJ.selectWindow("src");
            IJ.run(imp, "Custom Filter...", "filter=flt" + (n > 1 && all ? " process" : ""));
            List<Object> outs = new ArrayList<>();
            for (int i = 1; i <= imp.getStackSize(); i++) outs.add(rgbJ((ColorProcessor) imp.getStack().getProcessor(i)));
            cases.add(J.o("name", s[0], "width", w, "height", h, "stack", n, "processStack", n > 1 && all, "filter", J.image(filterImage("disc", 8)), "inputs", inputs, "outputs", outs));
        }
        closeAll();
        new Fx("fft", "custom_rgb", "fftCustom").call("IJ.run(imp, \"Custom Filter...\", \"filter=flt [process]\") on RGB images (brightness filtered, then the contrast stretch)").put("cases", cases).write();
    }


    /** FFT / Inverse FFT of an RGB image: the HSB brightness is transformed, the inverse puts it back into the original colours (FFT.doInverseTransform case 24). */
    static void fftRgb() throws Exception {
        List<Object> cases = new ArrayList<>();
        Object[][] sets = {{16, 16, 0}, {20, 12, 0}, {40, 30, 1}};
        for (Object[] st : sets) for (int mode = 0; mode < 3; mode++) {
            int w = (Integer) st[0], h = (Integer) st[1];
            boolean roi = (Integer) st[2] == 1;
            ColorProcessor cp = rgbImage(w, h, 1300 + w + h);
            ImagePlus imp = Gen.imp("src", cp.duplicate());
            if (roi) imp.setRoi(new Roi(5, 4, 20, 14));
            ImagePlus ps = FFT.forward(imp);
            FHT fht = (FHT) ps.getProperty("FHT");
            int n = fht.getWidth();
            ByteProcessor p = (ByteProcessor) ps.getProcessor();
            ImageProcessor ps8 = p.duplicate();
            if (mode == 1) {
                for (int i = 0; i < n * n; i++) p.set(i, 0);
                for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) if ((x - n / 2) * (x - n / 2) + (y - n / 2) * (y - n / 2) <= (n / 5) * (n / 5)) p.set(x, y, 255);
            } else if (mode == 2) {
                for (int y = n / 2 + 2; y < n / 2 + 5; y++) for (int x = n / 2 + 1; x < n / 2 + 8 && x < n; x++) p.set(x, y, 0);
            }
            ByteProcessor edited = (ByteProcessor) p.duplicate();
            ImagePlus inv = FFT.inverse(ps);
            cases.add(J.o("size", new int[]{w, h}, "roi", roi ? J.o("type", "rect", "x", 5, "y", 4, "w", 20, "h", 14) : null, "mask", mode == 0 ? "none" : mode == 1 ? "pass" : "filter",
                "input", rgbJ(cp), "padded", n, "ps8", J.image(ps8), "psEdited", J.image(edited), "outBitDepth", inv.getBitDepth(), "output", rgbJ((ColorProcessor) inv.getProcessor())));
        }
        new Fx("fft", "fft_rgb", "fft").call("FFT.forward / FFT.inverse of a ColorProcessor: fht = new FHT(pad(ip.getBrightness())), fht.rgb = ip.duplicate(); inverse: rgb.setBrightness(fht cropped), doMasking as for grey images").put("cases", cases).write();
    }

    // ---------------------------------------------------------------- Redisplay Power Spectrum
    static void edit(ImageProcessor p) {
        int n = p.getWidth();
        for (int y = n / 2 - 3; y < n / 2 + 4; y++) for (int x = n / 2 + 2; x < n / 2 + 9 && x < n; x++) p.set(x, y, 255);
        for (int y = 1; y < 5; y++) for (int x = 1; x < 6; x++) p.set(x, y, 0);
    }

    static void redisplay() throws Exception {
        List<Object> cases = new ArrayList<>();
        int[][] sizes = {{16, 16}, {20, 12}};
        for (int bits : new int[]{8, 16, 32}) for (int[] sz : sizes) {
            ImageProcessor src = img(bits, sz[0], sz[1], 600 + bits + sz[0]);
            ImagePlus ps = FFT.forward(Gen.imp("src", src.duplicate()));
            ImageProcessor before = ps.getProcessor().duplicate();
            edit(ps.getProcessor());
            ImageProcessor edited = ps.getProcessor().duplicate();
            FFT f = new FFT();
            Gen.set(f, "imp", ps);
            Method m = FFT.class.getDeclaredMethod("redisplayPowerSpectrum");
            m.setAccessible(true);
            m.invoke(f);
            cases.add(J.o("bitDepth", bits, "size", sz, "source", J.image(src), "powerSpectrum", J.image(before), "edited", J.image(edited), "output", J.image(ps.getProcessor()), "outBitDepth", ps.getBitDepth()));
        }
        // the 32-bit power spectrum of an FD Math result: Redisplay turns the image into the 8-bit spectrum
        {
            ImageProcessor p1 = img(8, 16, 16, 71), p2 = img(8, 16, 16, 72);
            ImagePlus out = doMath(Gen.imp("a", p1.duplicate()), Gen.imp("b", p2.duplicate()), 1, false, "Result");
            ImageProcessor before = out.getProcessor().duplicate();
            FFT f = new FFT();
            Gen.set(f, "imp", out);
            Method m = FFT.class.getDeclaredMethod("redisplayPowerSpectrum");
            m.setAccessible(true);
            m.invoke(f);
            cases.add(J.o("bitDepth", 32, "fdmath", J.o("operation", "Convolve", "image1", J.image(p1), "image2", J.image(p2)), "powerSpectrum", J.image(before),
                "output", J.image(out.getProcessor()), "outBitDepth", out.getBitDepth()));
        }
        closeAll();
        new Fx("fft", "redisplay", "fftRedisplay")
            .call("FFT.redisplayPowerSpectrum(): fht = imp.getProperty(\"FHT\"); imp.setProcessor(null, fht.getPowerSpectrum())")
            .put("cases", cases).write();
    }

    // ---------------------------------------------------------------- complex output of FFT Options
    static void complex() throws Exception {
        List<Object> cases = new ArrayList<>();
        int[][] sizes = {{16, 16}, {20, 12}};
        for (int bits : new int[]{8, 16, 32}) for (int[] sz : sizes) {
            ImageProcessor src = img(bits, sz[0], sz[1], 700 + bits + sz[0]);
            closeAll();
            ImagePlus imp = Gen.imp("src", src.duplicate());
            FFT fft = new FFT();
            Gen.set(fft, "imp", imp);
            Gen.set(fft, "showOutput", false);
            Gen.set(fft, "iDisplayComplex", true);
            fft.run("forward");
            ImagePlus cx = WindowManager.getImage("Complex of src");
            ImagePlus fftOf = (ImagePlus) Gen.get(fft, "imp2");
            ImageStack st = cx.getStack();
            Map<String, Object> c = J.o("bitDepth", bits, "size", sz, "source", J.image(src), "name", cx.getTitle(), "bitDepthOut", cx.getBitDepth(),
                "real", J.image(st.getProcessor(1)), "imaginary", J.image(st.getProcessor(2)),
                "labels", new String[]{st.getSliceLabel(1), st.getSliceLabel(2)},
                "displayMin", cx.getProcessor().getMin(), "displayMax", cx.getProcessor().getMax(),
                "props", J.o("type", cx.getProp(" "), "originalWidth", cx.getProp("Original width"), "originalHeight", cx.getProp("Original height")),
                "fftWindow", fftOf == null ? null : J.image(fftOf.getProcessor()));
            // the inverse of the complex stack (FFT.doComplexInverseTransform)
            FFT inv = new FFT();
            Gen.set(inv, "imp", cx);
            inv.run("inverse");
            ImagePlus back = null;
            int[] ids = WindowManager.getIDList();
            if (ids != null) for (int id : ids) { ImagePlus w = WindowManager.getImage(id); if (w != null && w != cx && w.getStackSize() == 2) back = w; }
            if (back != null) {
                ImageStack bs = back.getStack();
                c.put("inverse", J.o("name", back.getTitle(), "width", back.getWidth(), "height", back.getHeight(), "nSlices", bs.size(),
                    "real", J.image(bs.getProcessor(1)), "imaginary", J.image(bs.getProcessor(2)), "labels", new String[]{bs.getSliceLabel(1), bs.getSliceLabel(2)},
                    "displayMin", back.getProcessor().getMin(), "displayMax", back.getProcessor().getMax()));
            }
            cases.add(c);
        }
        closeAll();
        new Fx("fft", "complex", "fft")
            .call("FFT.doForwardTransform with iDisplayComplex: fht.getComplexTransform() (Real / Imaginary, swapped), enhanceContrast saturated=0.35, 'Complex of <title>'; inverse = FFT.run(\"inverse\") on the 2-slice stack")
            .put("cases", cases).write();
    }

    // ---------------------------------------------------------------- Make Circular Selection
    static void circle() throws Exception {
        List<Object> cases = new ArrayList<>();
        int[][] sizes = {{100, 80}, {64, 64}, {51, 33}};
        double[] radii = {24, 12.5, 7.25, 0.4, 0, 1, 25.5};
        for (int[] sz : sizes) for (double r : radii) {
            ImagePlus imp = Gen.imp("img", new ByteProcessor(sz[0], sz[1]));
            double xc = sz[0] / 2, yc = sz[1] / 2;     // int division as CircularRoiMaker
            double rr = r;
            if (rr > sz[0] / 2) rr = sz[0] / 2;
            if (rr > sz[1] / 2) rr = sz[1] / 2;
            imp.setRoi(new OvalRoi(xc - rr, yc - rr, rr * 2.0, rr * 2.0));
            Roi roi = imp.getRoi();
            Map<String, Object> c = J.o("size", sz, "radius", r, "clamped", rr, "defaultRadius", sz[0] / 4);
            if (roi == null) c.put("roi", null);
            else {
                c.put("roi", J.roi(roi));
                Rectangle2DView.put(c, roi);
            }
            cases.add(c);
        }
        new Fx("fft", "circle", "fftCircle")
            .call("CircularRoiMaker: new OvalRoi(xcenter-radius, ycenter-radius, 2*radius, 2*radius) with xcenter = width/2 (int division); ImagePlus.setRoi drops a roi of width and height 0")
            .put("cases", cases).write();
    }

    /** Exact (sub-pixel) frame of an OvalRoi next to the integer one of J.roi. */
    static final class Rectangle2DView {
        static void put(Map<String, Object> c, Roi roi) {
            java.awt.geom.Rectangle2D.Double b = roi.getFloatBounds();
            c.put("floatBounds", new double[]{b.x, b.y, b.width, b.height});
        }
    }

    // ---------------------------------------------------------------- Show Circular Masks
    static void masks() throws Exception {
        closeAll();
        new RankFilters().setup("masks", null);
        ImagePlus imp = WindowManager.getImage("Masks");
        ImageStack st = imp.getStack();
        List<Object> info = new ArrayList<>(), full = new ArrayList<>();
        int[] keep = {0, 1, 2, 3, 4, 5, 9, 20, 49, 98};
        Set<Integer> keepSet = new HashSet<>();
        for (int k : keep) keepSet.add(k);
        for (int i = 1; i <= st.size(); i++) {
            float[] px = (float[]) st.getPixels(i);
            int ones = 0; long h = 0xcbf29ce484222325L;
            for (float v : px) { if (v != 0f) ones++; h ^= (v != 0f ? 1 : 0); h *= 0x100000001b3L; }
            info.add(J.o("label", st.getSliceLabel(i), "ones", ones, "fnv", Long.toHexString(h)));
            if (keepSet.contains(i - 1)) {
                byte[] b = new byte[px.length];
                for (int k = 0; k < px.length; k++) b[k] = (byte) (px[k] != 0f ? 1 : 0);
                full.add(J.o("index", i - 1, "mask", J.b64(b, "u8", b.length)));
            }
        }
        new Fx("fft", "masks", "fftCircMasks")
            .call("new RankFilters().setup(\"masks\", null) -> showMasks(): 150 x 150 float slices, radius 0.5 .. 49.5 step 0.5, kernel from makeLineRadii")
            .put("name", imp.getTitle()).put("width", imp.getWidth()).put("height", imp.getHeight()).put("bitDepth", imp.getBitDepth()).put("nSlices", st.size())
            .put("displayMin", imp.getProcessor().getMin()).put("displayMax", imp.getProcessor().getMax())
            .put("slices", info).put("full", full).write();
        closeAll();
    }
}
