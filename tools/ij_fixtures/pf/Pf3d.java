import ij.*;
import ij.gui.*;
import ij.process.*;
import java.awt.image.IndexColorModel;
import java.nio.file.*;
import java.util.*;
import java.util.function.Supplier;

/**
 * Package PF, lane 3d: Process > Filters > Gaussian Blur 3D / Median 3D / Mean 3D / Minimum 3D / Maximum 3D / Variance 3D and
 * Image > Stacks > 3D Project, by IJ.run (macro keys x y z / projection axis slice initial total rotation lower upper opacity
 * surface interior interpolate all) on seeded stacks, RGB stacks and hyperstacks of ImageJ 1.54p.
 * Usage: Pf3d <outDir ending in ij-pf> [group ...]     groups: gauss filters project
 * Reuses the case wrapper, the JSON helpers and the seeded inputs of W4Stk.java (same folder, one compilation).
 * Never shipped, never run in CI.
 */
public class Pf3d {
    public static void main(String[] args) throws Exception {
        final Throwable[] err = new Throwable[1];
        Thread t = new Thread(() -> { try { work(args); } catch (Throwable e) { err[0] = e; } }, "Run$_fixtures");
        t.start();
        t.join();
        if (err[0] != null) { err[0].printStackTrace(); System.exit(1); }
        System.out.println("fixtures written: " + Fx.written.size() + " (errors: " + W4Stk.errors.size() + ")");
        for (String e : W4Stk.errors) System.out.println("  ERROR " + e);
        System.exit(0);
    }

    static void work(String[] args) throws Exception {
        Locale.setDefault(Locale.ROOT);
        new ij.ImageJ(ij.ImageJ.NO_SHOW);
        Prefs.blackBackground = true;
        Prefs.padEdges = false;
        Prefs.interpolateScaledImages = false;
        Fx.root = Paths.get(args[0]).toAbsolutePath().normalize();
        if (!Fx.root.getFileName().toString().equals("ij-pf")) throw new IllegalArgumentException("outDir must end in ij-pf");
        Set<String> only = new LinkedHashSet<>(Arrays.asList(args).subList(1, args.length));
        W4Dlg.startWatchdog();
        ij.macro.Interpreter.batchMode = true;
        for (String g : new String[]{"gauss", "filters", "project"}) {
            if (!only.isEmpty() && !only.contains(g)) continue;
            cleanGroup(g.equals("gauss") ? "gauss3d_" : g.equals("filters") ? "filter3d_" : "project_");
            W4Stk.closeAll();
            switch (g) {
                case "gauss": gauss(); break;
                case "filters": filters(); break;
                case "project": project(); break;
            }
            W4Stk.closeAll();
        }
    }

    static void cleanGroup(String prefix) throws java.io.IOException {
        Path dir = Fx.root.resolve("3d");
        if (!Files.isDirectory(dir)) return;
        try (DirectoryStream<Path> ds = Files.newDirectoryStream(dir, prefix + "*.json")) {
            for (Path f : ds) Files.delete(f);
        }
    }

    static String[] cat(String[]... p) {
        List<String> l = new ArrayList<>();
        for (String[] a : p) l.addAll(Arrays.asList(a));
        return l.toArray(new String[0]);
    }

    /** Hyperstack c x z x t with a display range per channel (16-bit: 4000..40000 of the 0..60000 data; the channels differ). */
    static ImagePlus hyper(String title, int bits, int nc, int nz, int nt, long seed, boolean composite) {
        ImagePlus h = In.hyper(title, bits, 20, 12, nc, nz, nt, seed, composite);
        if (h instanceof CompositeImage) {
            CompositeImage ci = (CompositeImage) h;
            for (int c = 1; c <= nc; c++) {
                ci.setC(c);
                if (bits == 16) ci.setDisplayRange(3000 * c, 45000 - 4000 * c);
                else if (bits == 8) ci.setDisplayRange(10 * c, 240 - 20 * c);
            }
            ci.setPosition(1, 1, 1);
        }
        return h;
    }

    static ImagePlus rgbStack(String title, int w, int h, int n, long seed) { return In.rgbStack(title, w, h, n, seed); }

    static ImagePlus asHyper(ImagePlus imp, int c, int z, int t) {
        imp.setDimensions(c, z, t);
        imp.setOpenAsHyperStack(true);
        return imp;
    }

    // ------------------------------------------------------------------ Gaussian Blur 3D
    static void gauss() {
        String[] o = {"x=2 y=2 z=2", "x=1.5 y=0 z=1", "x=0 y=0 z=2", "x=0 y=0 z=0", "x=2 y=1 z=0", "x=0.4 y=3 z=1.2"};
        for (int bits : new int[]{8, 16, 32}) {
            final int bd = bits;
            W4Stk.kase("3d", "gauss3d_stack_" + Gen.bits(bits), "gaussianBlur3d", f ->
                W4Stk.multi(f, () -> In.stack("stk", bd, 13, 9, 6, 21 + bd), "Gaussian Blur 3D...", o));
        }
        W4Stk.kase("3d", "gauss3d_noise_u8", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> In.noiseStack("n8", 8, 11, 7, 5, 4), "Gaussian Blur 3D...", "x=1 y=1 z=1", "x=2 y=0.5 z=1.5"));
        // sigma above 2 * 4 + 0.5: the downscaling path of GaussianBlur.blur1Direction, in each of the three directions
        W4Stk.kase("3d", "gauss3d_large_sigma_f32", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> In.stack("big", 32, 30, 26, 24, 5), "Gaussian Blur 3D...", "x=9 y=0 z=0", "x=0 y=10 z=0", "x=0 y=0 z=9.5", "x=9 y=9 z=9"));
        W4Stk.kase("3d", "gauss3d_large_sigma_u8", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> In.stack("big8", 8, 30, 26, 24, 6), "Gaussian Blur 3D...", "x=9 y=10 z=9"));
        W4Stk.kase("3d", "gauss3d_rgb", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> rgbStack("rgb", 13, 9, 5, 3), "Gaussian Blur 3D...", "x=1 y=1 z=1", "x=2 y=0 z=2", "x=0 y=0 z=1.5"));
        W4Stk.kase("3d", "gauss3d_hyper_1c_u16", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> hyper("h1", 16, 1, 3, 2, 7, false), "Gaussian Blur 3D...", "x=1 y=1 z=1", "x=0 y=0 z=2"));
        W4Stk.kase("3d", "gauss3d_hyper_2c_u16", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> hyper("h2", 16, 2, 4, 1, 8, true), "Gaussian Blur 3D...", "x=1 y=1 z=1", "x=0 y=0 z=2", "x=1.5 y=0.5 z=0"));
        W4Stk.kase("3d", "gauss3d_hyper_2c_zt_u8", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> hyper("h3", 8, 2, 3, 2, 9, true), "Gaussian Blur 3D...", "x=1 y=1 z=1", "x=0 y=0 z=1.5"));
        W4Stk.kase("3d", "gauss3d_hyper_2c_frames_f32", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> hyper("h4", 32, 2, 1, 4, 10, true), "Gaussian Blur 3D...", "x=0 y=0 z=1", "x=1 y=1 z=1"));
        W4Stk.kase("3d", "gauss3d_frames_stack_u8", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> asHyper(In.stack("fr", 8, 13, 9, 4, 11), 1, 1, 4), "Gaussian Blur 3D...", "x=1 y=1 z=1"));
        W4Stk.kase("3d", "gauss3d_composite_refused", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> hyper("c3", 8, 3, 1, 1, 12, true), "Gaussian Blur 3D...", "x=1 y=1 z=1"));
        W4Stk.kase("3d", "gauss3d_single_image_u8", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> In.noiseStack("one", 8, 13, 9, 1, 13), "Gaussian Blur 3D...", "x=1 y=1 z=1", "x=0 y=0 z=1"));
        W4Stk.kase("3d", "gauss3d_selection_u8", "gaussianBlur3d", f ->
            W4Stk.multi(f, () -> { ImagePlus i = In.stack("sel", 8, 13, 9, 5, 14); i.setRoi(new Roi(3, 2, 6, 5)); return i; }, "Gaussian Blur 3D...", "x=1 y=1 z=1"));
    }

    // ------------------------------------------------------------------ Median / Mean / Minimum / Maximum / Variance 3D
    static final String[][] FILTERS = {{"median", "Median 3D..."}, {"mean", "Mean 3D..."}, {"min", "Minimum 3D..."}, {"max", "Maximum 3D..."}, {"var", "Variance 3D..."}};

    static void filters() {
        String[] o = {"x=2 y=2 z=2", "x=1.5 y=1 z=2.5", "x=0 y=2 z=1", "x=2 y=2 z=0", "x=0 y=0 z=0", "x=1 y=1 z=1"};
        for (String[] fl : FILTERS) {
            final String cmd = fl[1], id = fl[0];
            for (int bits : new int[]{8, 16, 32}) {
                final int bd = bits;
                W4Stk.kase("3d", "filter3d_" + id + "_stack_" + Gen.bits(bits), "filters3d", f ->
                    W4Stk.multi(f, () -> In.stack("stk", bd, 13, 9, 6, 31 + bd), cmd, o));
                W4Stk.kase("3d", "filter3d_" + id + "_noise_" + Gen.bits(bits), "filters3d", f ->
                    W4Stk.multi(f, () -> In.noiseStack("nz", bd, 9, 7, 5, 41 + bd), cmd, "x=1 y=1 z=1", "x=2 y=1.5 z=1", "x=1 y=2 z=3"));
            }
            W4Stk.kase("3d", "filter3d_" + id + "_rgb", "filters3d", f ->
                W4Stk.multi(f, () -> rgbStack("rgb", 11, 8, 4, 5), cmd, "x=1 y=1 z=1", "x=2 y=1 z=0"));
            W4Stk.kase("3d", "filter3d_" + id + "_hyper_1c_u16", "filters3d", f ->
                W4Stk.multi(f, () -> hyper("h1", 16, 1, 3, 2, 7, false), cmd, "x=1 y=1 z=1", "x=1 y=1 z=2"));
            W4Stk.kase("3d", "filter3d_" + id + "_hyper_2c_u16", "filters3d", f ->
                W4Stk.multi(f, () -> hyper("h2", 16, 2, 4, 1, 8, true), cmd, "x=1 y=1 z=1", "x=2 y=0 z=1"));
            W4Stk.kase("3d", "filter3d_" + id + "_hyper_2c_frames_u8", "filters3d", f ->
                W4Stk.multi(f, () -> hyper("h4", 8, 2, 1, 4, 10, true), cmd, "x=1 y=1 z=1"));
        }
        // the display range after the step is the data range of the plane on show: not slice 1
        for (String[] fl : new String[][]{FILTERS[0], FILTERS[4]}) {
            final String cmd = fl[1], id = fl[0];
            W4Stk.kase("3d", "filter3d_" + id + "_position_stack_u16", "filters3d", f ->
                W4Stk.multi(f, () -> { ImagePlus i = In.stack("pos", 16, 13, 9, 6, 61); i.setSlice(4); return i; }, cmd, "x=1 y=1 z=1"));
            W4Stk.kase("3d", "filter3d_" + id + "_position_hyper_2c_u16", "filters3d", f ->
                W4Stk.multi(f, () -> { ImagePlus i = hyper("posh", 16, 2, 4, 1, 62, true); i.setPosition(2, 3, 1); return i; }, cmd, "x=1 y=1 z=1"));
            W4Stk.kase("3d", "filter3d_" + id + "_position_hyper_1c_u16", "filters3d", f ->
                W4Stk.multi(f, () -> { ImagePlus i = hyper("posh", 16, 1, 3, 2, 63, false); i.setPosition(1, 2, 2); return i; }, cmd, "x=1 y=1 z=1"));
        }
        W4Stk.kase("3d", "filter3d_5d_refused", "filters3d", f ->
            W4Stk.multi(f, () -> hyper("h5", 8, 2, 3, 2, 9, true), "Median 3D...", "x=1 y=1 z=1"));
        W4Stk.kase("3d", "filter3d_composite_refused", "filters3d", f ->
            W4Stk.multi(f, () -> hyper("c3", 8, 3, 1, 1, 12, true), "Median 3D...", "x=1 y=1 z=1"));
        W4Stk.kase("3d", "filter3d_single_image_u8", "filters3d", f ->
            W4Stk.multi(f, () -> In.noiseStack("one", 8, 13, 9, 1, 13), "Median 3D...", "x=1 y=1 z=1", "x=2 y=2 z=0"));
        W4Stk.kase("3d", "filter3d_nan_f32", "filters3d", f ->
            W4Stk.multi(f, () -> {
                ImagePlus i = In.stack("nan", 32, 9, 7, 4, 77);
                float[] p = (float[]) i.getStack().getProcessor(2).getPixels();
                p[10] = Float.NaN; p[11] = Float.NaN; p[30] = Float.NaN;
                float[] q = (float[]) i.getStack().getProcessor(3).getPixels();
                q[10] = Float.NaN; q[0] = Float.NEGATIVE_INFINITY; q[1] = Float.POSITIVE_INFINITY; q[2] = -0f;
                return i;
            }, "Median 3D...", "x=1 y=1 z=1"));
        for (String[] fl : FILTERS) {
            final String cmd = fl[1], id = fl[0];
            if (id.equals("median")) continue;
            W4Stk.kase("3d", "filter3d_" + id + "_nan_f32", "filters3d", f ->
                W4Stk.multi(f, () -> {
                    ImagePlus i = In.stack("nan", 32, 9, 7, 4, 77);
                    float[] p = (float[]) i.getStack().getProcessor(2).getPixels();
                    p[10] = Float.NaN; p[11] = Float.NaN; p[30] = Float.NaN;
                    return i;
                }, cmd, "x=1 y=1 z=1"));
        }
    }

    // ------------------------------------------------------------------ 3D Project
    static String P(String method, String axis, double slice, int initial, int total, int rotation, int lower, int upper, int opacity, int surface, int interior, boolean interpolate, boolean all) {
        return "projection=[" + method + "] axis=" + axis + " slice=" + slice + " initial=" + initial + " total=" + total + " rotation=" + rotation
            + " lower=" + lower + " upper=" + upper + " opacity=" + opacity + " surface=" + surface + " interior=" + interior + (interpolate ? " interpolate" : "") + (all ? " all" : "");
    }

    static ImagePlus vol(String title, int bits, int w, int h, int n, long seed, double depth) {
        ImagePlus i = In.stack(title, bits, w, h, n, seed);
        i.getCalibration().pixelDepth = depth;
        return i;
    }

    static void project() {
        final String[] methods = {"Nearest Point", "Brightest Point", "Mean Value"};
        final String[] axes = {"X-Axis", "Y-Axis", "Z-Axis"};
        // every method x axis, default depth cueing
        for (String m : methods) for (String a : axes) {
            final String mm = m, aa = a;
            W4Stk.kase("3d", "project_u8_" + m.split(" ")[0].toLowerCase() + "_" + a.charAt(0), "project3d", f ->
                W4Stk.multi(f, () -> vol("v8", 8, 24, 20, 9, 3, 1.0), "3D Project...",
                    P(mm, aa, 1, 0, 90, 30, 1, 255, 0, 100, 50, false, false), P(mm, aa, 1, 45, 180, 45, 20, 220, 0, 60, 30, false, false)));
        }
        // opacity and depth cueing variants
        for (String a : axes) {
            final String aa = a;
            W4Stk.kase("3d", "project_u8_opacity_" + a.charAt(0), "project3d", f ->
                W4Stk.multi(f, () -> vol("v8", 8, 24, 20, 9, 4, 1.0), "3D Project...",
                    P("Brightest Point", aa, 1, 0, 60, 30, 1, 255, 50, 100, 50, false, false),
                    P("Mean Value", aa, 1, 0, 60, 30, 1, 255, 30, 40, 100, false, false),
                    P("Nearest Point", aa, 1, 0, 60, 30, 1, 255, 70, 50, 50, false, false),
                    P("Brightest Point", aa, 1, 0, 60, 30, 1, 255, 100, 0, 0, false, false)));
        }
        // angles: negative increment, increment 0, a total that is not a multiple, a full turn
        W4Stk.kase("3d", "project_u8_angles", "project3d", f ->
            W4Stk.multi(f, () -> vol("v8", 8, 24, 20, 9, 5, 1.0), "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 90, -30, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 1, 0, 90, 0, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 1, 0, 0, 0, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 1, 350, 100, 40, 1, 255, 0, 100, 50, false, false),
                P("Nearest Point", "X-Axis", 1, 0, 359, 120, 1, 255, 0, 100, 50, false, false),
                P("Mean Value", "Z-Axis", 1, 10, 360, 90, 1, 255, 0, 100, 50, false, false)));
        // slice spacing, with and without interpolation, and the "too large" refusal
        W4Stk.kase("3d", "project_u8_spacing", "project3d", f ->
            W4Stk.multi(f, () -> vol("v8", 8, 24, 20, 7, 6, 1.0), "3D Project...",
                P("Brightest Point", "Y-Axis", 2.5, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 2.5, 0, 60, 30, 1, 255, 0, 100, 50, true, false),
                P("Nearest Point", "X-Axis", 3, 0, 60, 30, 1, 255, 0, 100, 50, true, false),
                P("Mean Value", "Z-Axis", 0.5, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 150, 0, 60, 30, 1, 255, 0, 100, 50, false, false)));
        // calibrated stack: the spacing field shows pixelDepth (microns), the ratio to pixelWidth is the interval
        W4Stk.kase("3d", "project_u8_calibrated", "project3d", f ->
            W4Stk.multi(f, () -> { ImagePlus i = In.stack("cal", 8, 24, 20, 6, 7); In.calibrate(i); return i; }, "3D Project...",
                P("Brightest Point", "Y-Axis", 2, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 3, 0, 60, 30, 1, 255, 0, 100, 50, true, false)));
        for (int bits : new int[]{16, 32}) {
            final int bd = bits;
            W4Stk.kase("3d", "project_" + Gen.bits(bits), "project3d", f ->
                W4Stk.multi(f, () -> vol("v", bd, 24, 20, 8, 8 + bd, 1.0), "3D Project...",
                    P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                    P("Nearest Point", "X-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                    P("Mean Value", "Z-Axis", 1, 0, 60, 30, 0, 255, 0, 100, 50, false, false),
                    P("Brightest Point", "Y-Axis", 2, 0, 60, 30, 1, 255, 0, 100, 50, true, false)));
            W4Stk.kase("3d", "project_" + Gen.bits(bits) + "_display_range", "project3d", f ->
                W4Stk.multi(f, () -> { ImagePlus i = vol("v", bd, 24, 20, 8, 9 + bd, 1.0); i.setDisplayRange(bd == 16 ? 8000 : 0, bd == 16 ? 30000 : 150); return i; }, "3D Project...",
                    P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false)));
        }
        W4Stk.kase("3d", "project_u8_inverted_lut", "project3d", f ->
            W4Stk.multi(f, () -> { ImagePlus i = vol("inv", 8, 24, 20, 6, 10, 1.0); i.getProcessor().invertLut(); return i; }, "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false)));
        W4Stk.kase("3d", "project_u8_selection", "project3d", f ->
            W4Stk.multi(f, () -> { ImagePlus i = vol("sel", 8, 24, 20, 8, 11, 1.0); i.setRoi(new Roi(5, 3, 13, 11)); return i; }, "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Nearest Point", "X-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Mean Value", "Z-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 2, 0, 60, 30, 1, 255, 0, 100, 50, true, false)));
        W4Stk.kase("3d", "project_rgb", "project3d", f ->
            W4Stk.multi(f, () -> { ImagePlus i = rgbStack("rgb", 20, 16, 6, 12); i.getCalibration().pixelDepth = 1; return i; }, "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Nearest Point", "X-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Mean Value", "Z-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 2, 0, 60, 30, 1, 255, 0, 100, 50, true, false)));
        W4Stk.kase("3d", "project_single_image", "project3d", f ->
            W4Stk.multi(f, () -> In.image("one", 8, 24, 20, 13), "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false)));
        // hyperstacks
        W4Stk.kase("3d", "project_hyper_1c_u8", "project3d", f ->
            W4Stk.multi(f, () -> { ImagePlus h = hyper("h1", 8, 1, 4, 2, 14, false); h.getCalibration().pixelDepth = 1; return h; }, "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, true),
                P("Mean Value", "X-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, true)));
        W4Stk.kase("3d", "project_hyper_1c_frame2_u8", "project3d", f ->
            W4Stk.multi(f, () -> { ImagePlus h = hyper("h1", 8, 1, 4, 2, 15, false); h.setPosition(1, 2, 2); return h; }, "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false)));
        W4Stk.kase("3d", "project_hyper_2c_u16", "project3d", f ->
            W4Stk.multi(f, () -> { ImagePlus h = hyper("h2", 16, 2, 4, 1, 16, true); h.getCalibration().pixelDepth = 1; return h; }, "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Nearest Point", "Z-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false)));
        W4Stk.kase("3d", "project_hyper_2c_frames_u8", "project3d", f ->
            W4Stk.multi(f, () -> { ImagePlus h = hyper("h3", 8, 2, 3, 2, 17, true); h.getCalibration().pixelDepth = 1; return h; }, "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, true),
                P("Mean Value", "Y-Axis", 2, 0, 60, 30, 1, 255, 0, 100, 50, true, true)));
        W4Stk.kase("3d", "project_hyper_2c_color_mode", "project3d", f ->
            W4Stk.multi(f, () -> { ImagePlus h = hyper("h5", 8, 2, 3, 1, 21, true); ((CompositeImage) h).setMode(IJ.COLOR); h.getCalibration().pixelDepth = 1; return h; }, "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false)));
        W4Stk.kase("3d", "project_hyper_1z_refused", "project3d", f ->
            W4Stk.multi(f, () -> hyper("h4", 8, 2, 1, 3, 18, true), "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false)));
        W4Stk.kase("3d", "project_hyper_rgb", "project3d", f ->
            W4Stk.multi(f, () -> asHyper(rgbStack("rgbh", 20, 16, 6, 19), 1, 3, 2), "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false),
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, true)));
        W4Stk.kase("3d", "project_frames_stack_u8", "project3d", f ->
            W4Stk.multi(f, () -> asHyper(vol("fr", 8, 24, 20, 4, 20, 1.0), 1, 1, 4), "3D Project...",
                P("Brightest Point", "Y-Axis", 1, 0, 60, 30, 1, 255, 0, 100, 50, false, false)));
    }
}
