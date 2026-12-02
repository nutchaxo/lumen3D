import ij.*;
import ij.gui.*;
import ij.measure.*;
import ij.plugin.Orthogonal_Views;
import ij.process.*;
import java.nio.file.*;
import java.util.*;

/**
 * Orthogonal Views (ij.plugin.Orthogonal_Views, ImageJ 1.54p) goldens: the XZ / YZ images the plugin builds at a few crosshair positions, and the
 * values the Stack.*OrthoViews macro members return. Needs a desktop session (the plugin works on an ImageWindow). Local only, never CI.
 * Usage: PfOrtho <outDir ending in ij-pf/ortho>
 */
public class PfOrtho {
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
        Fx.root = Paths.get(args[0]).toAbsolutePath().normalize().getParent();
        ij.macro.Interpreter.batchMode = false;
        Orthogonal_Views.stop();

        // each case: name, image, rotateYZ, flipXZ, set-up, crosshair positions (x, y, z 0-based; a negative = past the far edge) after the initial one
        if (args.length > 1 && args[1].equals("macro")) { macro(); return; }
        int[][] locs = {{5, 7, 2}, {0, 0, 0}, {-1, -1, -1}};
        ortho("a8_plain", In.stack("a8", 8, 30, 18, 12, 11), false, false, null, locs);
        ortho("a8_plain_rotate", In.stack("a8r", 8, 30, 18, 12, 11), true, false, null, locs);
        ortho("a8_plain_flip", In.stack("a8f", 8, 30, 18, 12, 11), false, true, null, locs);
        ortho("a8_plain_rotate_flip", In.stack("a8rf", 8, 30, 18, 12, 11), true, true, null, locs);
        ortho("b16_cal", In.calibrate2(In.stack("b16", 16, 30, 18, 6, 21)), false, false, null, locs);
        ortho("b16_cal_rotate_flip", In.calibrate2(In.stack("b16rf", 16, 30, 18, 6, 21)), true, true, null, locs);
        ortho("c32_aniso", cal(In.stack("c32", 32, 26, 20, 5, 31), 0.5, 0.25, 1.5, "um"), false, false, null, locs);
        ortho("c32_aniso_rotate", cal(In.stack("c32r", 32, 26, 20, 5, 31), 0.5, 0.25, 1.5, "um"), true, false, null, locs);
        ortho("d8_frac", cal(In.stack("d8", 8, 22, 14, 7, 41), 1.0, 1.0, 0.4, "mm"), false, false, null, locs);
        ortho("e_rgb", cal(In.rgbStack("e", 24, 16, 6, 51), 0.5, 0.5, 1.0, "um"), false, false, null, locs);
        ortho("e_rgb_plain", In.rgbStack("e2", 24, 16, 5, 52), true, false, null, locs);
        ortho("f_range16", In.stack("f16", 16, 30, 18, 8, 61), false, false, imp -> imp.setDisplayRange(1000, 30000), locs);
        ortho("g_inverted_lut", In.stack("g8", 8, 30, 18, 8, 71), false, false, imp -> IJ.run(imp, "Invert LUT", ""), locs);
        ortho("h_fire_lut", In.stack("h8", 8, 30, 18, 8, 81), false, false, imp -> IJ.run(imp, "Fire", ""), locs);
        ortho("i_hyper_composite", cal(In.hyper("i", 8, 24, 16, 2, 5, 2, 91, true), 0.5, 0.5, 1.0, "um"), false, false, imp -> imp.setPosition(2, 2, 2), locs);
        ortho("i_hyper_composite_c1_t1", In.hyper("i1", 8, 24, 16, 3, 4, 2, 92, true), false, false, imp -> imp.setPosition(1, 1, 1), locs);
        ortho("j_hyper_color", In.hyper("j", 16, 24, 16, 2, 4, 2, 93, true), false, false, imp -> { ((CompositeImage) imp).setMode(IJ.COLOR); imp.setPosition(2, 3, 2); }, locs);
        ortho("j_hyper_gray", In.hyper("jg", 8, 24, 16, 2, 4, 2, 94, true), false, false, imp -> { ((CompositeImage) imp).setMode(IJ.GRAYSCALE); imp.setPosition(2, 1, 1); }, locs);
        ortho("k_hyper_1c_zt", cal(In.hyper("k", 16, 24, 16, 1, 4, 3, 95, false), 0.5, 0.5, 2.0, "um"), false, false, imp -> imp.setPosition(1, 2, 3), locs);
        ortho("l_hyper_rgb_zt", rgbHyper(), false, false, imp -> imp.setPosition(1, 2, 2), locs);
        ortho("m_two_slices", In.stack("m", 8, 20, 12, 2, 101), false, false, null, new int[][]{{3, 4, 1}, {3, 4, 0}});
        macro();
    }

    static ImagePlus cal(ImagePlus imp, double pw, double ph, double pd, String unit) {
        Calibration c = imp.getCalibration();
        c.setUnit(unit); c.pixelWidth = pw; c.pixelHeight = ph; c.pixelDepth = pd;
        imp.setCalibration(c);
        return imp;
    }

    static ImagePlus rgbHyper() {
        ImagePlus s = In.rgbStack("lrgb", 24, 16, 8, 111);
        s.setDimensions(1, 4, 2);
        s.setOpenAsHyperStack(true);
        return s;
    }

    interface Pre { void apply(ImagePlus imp); }

    static Object get(Object o, String field) { try { return Gen.get(o, field); } catch (Exception e) { throw new RuntimeException(e); } }

    static void waitFor(java.util.function.BooleanSupplier ok, long ms) {
        long t0 = System.currentTimeMillis();
        while (!ok.getAsBoolean() && System.currentTimeMillis() - t0 < ms) IJ.wait(20);
    }

    static Map<String, Object> view(ImagePlus im) {
        Map<String, Object> m = Stk.stack(im);
        Calibration c = im.getCalibration();
        m.put("xUnit", c.getXUnit()); m.put("yUnit", c.getYUnit()); m.put("zUnit", c.getZUnit());
        m.put("invertY", c.getInvertY());
        return m;
    }

    static void ortho(String name, ImagePlus imp, boolean rotate, boolean flip, Pre pre, int[][] locs) {
        Fx f = new Fx("ortho", name, "orthogonalViews");
        Prefs.rotateYZ = rotate;
        Prefs.flipXZ = flip;
        imp.show();
        waitFor(() -> imp.getWindow() != null, 5000);
        if (pre != null) pre.apply(imp);
        imp.updateAndDraw();
        f.put("rotateYZ", rotate);
        f.put("flipXZ", flip);
        f.put("source", Stk.stack(imp));
        f.put("sourcePosition", J.o("c", imp.getChannel(), "z", imp.getSlice(), "t", imp.getFrame()));
        IJ.run(imp, "Orthogonal Views", "");
        Orthogonal_Views ov = Orthogonal_Views.getInstance();
        if (ov == null) { f.put("error", "no instance"); f.write(); Orthogonal_Views.stop(); W4Stk.closeAll(); return; }
        waitFor(() -> (Boolean) get(ov, "initialized"), 10000);
        IJ.wait(1500);
        List<Object> states = new ArrayList<>();
        states.add(snap(ov, imp, null));
        for (int[] l : locs) {
            int nz = imp.isHyperStack() ? imp.getNSlices() : imp.getStackSize();
            int x = l[0] < 0 ? imp.getWidth() + 10 : l[0], y = l[1] < 0 ? imp.getHeight() + 10 : l[1], z = l[2] < 0 ? nz - 1 : l[2];
            ov.setCrossLoc(x, y, z);
            int cx = Math.max(0, Math.min(imp.getWidth() - 1, x)), cy = Math.max(0, Math.min(imp.getHeight() - 1, y));
            final String xt = "XZ " + cy;
            waitFor(() -> ov.getXZImage().getTitle().equals(xt) && ov.getYZImage().getTitle().endsWith(" " + cx), 5000);
            IJ.wait(300);
            states.add(snap(ov, imp, new int[]{x, y, z}));
        }
        f.put("states", states);
        Orthogonal_Views.stop();
        waitFor(() -> Orthogonal_Views.getInstance() == null, 5000);
        W4Stk.closeAll();
        f.write();
    }

    static Map<String, Object> snap(Orthogonal_Views ov, ImagePlus imp, int[] asked) {
        Map<String, Object> s = new LinkedHashMap<>();
        if (asked != null) s.put("asked", asked);
        s.put("crossLoc", ov.getCrossLoc());
        s.put("position", J.o("c", imp.getChannel(), "z", imp.getSlice(), "t", imp.getFrame()));
        s.put("xz", view(ov.getXZImage()));
        s.put("yz", view(ov.getYZImage()));
        return s;
    }

    /** The Stack.*OrthoViews members, as a macro calls them (ids reduced to what they are: the image behind each). */
    static void macro() {
        Fx f = new Fx("ortho", "macro_members", "orthogonalViewsMacro");
        Prefs.rotateYZ = false; Prefs.flipXZ = false;
        ImagePlus imp = In.stack("mm", 8, 30, 18, 12, 11);
        imp.show();
        waitFor(() -> imp.getWindow() != null, 5000);
        String code =
            "s = \"\";\n" +
            "selectImage(\"mm\"); src = getImageID();\n" +
            "Stack.getOrthoViewsIDs(a, b, c); s = s + \"before=\" + a + \",\" + b + \",\" + c + \";\";\n" +
            "s = s + \"idBefore=\" + Stack.getOrthoViewsID() + \";\";\n" +
            "Stack.getOrthoViews(x, y, z); s = s + \"locBefore=\" + x + \",\" + y + \",\" + z + \";\";\n" +
            "Stack.setOrthoViews(3, 3, 3);\n" +
            "Stack.startOrthoViews();\n" +
            "wait(3000);\n" +
            "s = s + \"idAfter=\" + (Stack.getOrthoViewsID() == src) + \";\";\n" +
            "s = s + \"currentIsSource=\" + (getImageID() == src) + \";\";\n" +
            "Stack.getOrthoViewsIDs(xy, yz, xz);\n" +
            "print(\"ids \" + xy + \" \" + yz + \" \" + xz + \" src \" + src + \" n \" + nImages);\n" +
            "s = s + \"ids=\" + (xy == src) + \",\" + (yz != xz) + \",\" + (yz < 0) + \",\" + (xz < 0) + \";\";\n" +
            "selectImage(yz); s = s + \"yzTitle=\" + getTitle() + \";\"; s = s + \"yzSize=\" + getWidth() + \"x\" + getHeight() + \";\";\n" +
            "selectImage(xz); s = s + \"xzTitle=\" + getTitle() + \";\"; s = s + \"xzSize=\" + getWidth() + \"x\" + getHeight() + \";\";\n" +
            "selectImage(src);\n" +
            "Stack.getOrthoViews(x, y, z); s = s + \"loc0=\" + x + \",\" + y + \",\" + z + \";\";\n" +
            "Stack.setOrthoViews(5, 4, 3); Stack.getOrthoViews(x, y, z); s = s + \"loc1=\" + x + \",\" + y + \",\" + z + \";\";\n" +
            "s = s + \"slice1=\" + getSliceNumber() + \";\";\n" +
            "Stack.setOrthoViews(5, 4, 100); Stack.getOrthoViews(x, y, z); s = s + \"loc4=\" + x + \",\" + y + \",\" + z + \";\";\n" +
            "s = s + \"slice4=\" + getSliceNumber() + \";\";\n" +
            "Stack.setOrthoViews(6, 5, 0); Stack.getOrthoViews(x, y, z); s = s + \"loc5=\" + x + \",\" + y + \",\" + z + \";\";\n" +
            "wait(1500);\n" +
            "selectImage(xz); s = s + \"xzTitle5=\" + getTitle() + \";\";\n" +
            "selectImage(yz); s = s + \"yzTitle5=\" + getTitle() + \";\";\n" +
            "selectImage(src);\n" +
            "Stack.startOrthoViews();\n" +
            "Stack.getOrthoViewsIDs(xy2, yz2, xz2); s = s + \"startAgainSame=\" + (xy2 == xy && yz2 == yz && xz2 == xz) + \";\";\n" +
            "nBefore = nImages;\n" +
            "Stack.stopOrthoViews();\n" +
            "wait(1500);\n" +
            "s = s + \"nImages=\" + nBefore + \"->\" + nImages + \";\";\n" +
            "s = s + \"idStopped=\" + Stack.getOrthoViewsID() + \";\";\n" +
            "Stack.getOrthoViewsIDs(a, b, c); s = s + \"idsStopped=\" + a + \",\" + b + \",\" + c + \";\";\n" +
            "Stack.getOrthoViews(x, y, z); s = s + \"locStopped=\" + x + \",\" + y + \",\" + z + \";\";\n" +
            "s = s + \"open=\" + isOpen(yz) + \",\" + isOpen(xz) + \",\" + isOpen(src) + \";\";\n" +
            "Stack.stopOrthoViews();\n" +
            "Stack.setOrthoViews(1, 1, 1);\n" +
            "return s;\n";
        IJ.log("\\Clear");
        IJ.redirectErrorMessages();
        final Thread me = Thread.currentThread();
        Thread dog = new Thread(() -> { try { Thread.sleep(40000); } catch (InterruptedException e) { return; }
            for (StackTraceElement e : me.getStackTrace()) System.out.println("  at " + e); System.out.println("LOG: " + IJ.getLog()); System.exit(2); });
        dog.setDaemon(true); dog.start();
        String r = IJ.runMacro(code);
        f.put("log", IJ.getLog());
        f.put("result", r);
        f.put("macro", code);
        Orthogonal_Views.stop();
        waitFor(() -> Orthogonal_Views.getInstance() == null, 5000);
        W4Stk.closeAll();
        f.write();
    }
}
