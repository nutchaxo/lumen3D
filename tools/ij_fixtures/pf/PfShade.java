import ij.*;
import ij.gui.*;
import ij.plugin.LutLoader;
import ij.plugin.filter.Shadows;
import ij.process.*;
import java.io.File;
import java.nio.*;
import java.nio.file.*;
import java.util.*;

/**
 * ImageJ 1.54p oracle of package PF, lane shade, part 1: Process > Shadows (the real ij.plugin.filter.Shadows class, run the way
 * PlugInFilterRunner runs it) and the file LUTs of Fiji 2.18 (what ij.plugin.LutLoader.openLut reads from luts/*.lut).
 *
 *   PfShade <outRoot ending in ij-pf> <fijiLutsDir> [group ...]      groups: shadows luts
 *
 * Output: <outRoot>/shade/*.json. Never shipped, never run in CI. Class names of this lane start with PfShade.
 */
public class PfShade {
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
        Prefs.blackBackground = true;
        Prefs.padEdges = false;
        Fx.root = Paths.get(args[0]).toAbsolutePath().normalize();
        if (!Fx.root.getFileName().toString().equals("ij-pf")) throw new IllegalArgumentException("outRoot must end in ij-pf");
        String lutsDir = args[1];
        Set<String> groups = new HashSet<>(Arrays.asList(args).subList(2, args.length));
        boolean all = groups.isEmpty();
        if (all || groups.contains("shadows")) shadows();
        if (all || groups.contains("luts")) luts(lutsDir);
        if (all || groups.contains("displayluts")) displayLuts();
        if (all || groups.contains("calbar")) { System.setProperty("java.awt.headless", "false"); new ij.ImageJ(ij.ImageJ.NO_SHOW); Prefs.blackBackground = true; PfShadeCal.calBar(); }
        if (all || groups.contains("label")) { System.setProperty("java.awt.headless", "false"); if (!(all || groups.contains("calbar"))) { new ij.ImageJ(ij.ImageJ.NO_SHOW); Prefs.blackBackground = true; } PfShadeCal.label(); }
    }

    // ---------------------------------------------------------------- Shadows
    static final String[] DIRS = {"north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"};

    static ImageProcessor base(int bits, int w, int h, long seed) {
        ImageProcessor ip = Gen.tex(bits, w, h, seed);
        // extremes so the clamps of every type fire
        if (bits == 8) { for (int i = 0; i < 9; i++) ip.set(i, 0); for (int i = 9; i < 18; i++) ip.set(i, 255); }
        if (bits == 16) { for (int i = 0; i < 9; i++) ip.set(i, 0); for (int i = 9; i < 18; i++) ip.set(i, 65535); }
        return ip;
    }

    static ColorProcessor rgbImage(int w, int h, long seed) {
        Random r = new Random(seed);
        int[] p = new int[w * h];
        for (int i = 0; i < p.length; i++) {
            int v = r.nextInt(16777216);
            if (i < 9) v = 0; else if (i < 18) v = 0xffffff; else if (i < 27) v = 0xff0000 | (r.nextInt(256));
            p[i] = 0xff000000 | v;
        }
        return new ColorProcessor(w, h, p);
    }

    static Map<String, Object> rgbJson(ColorProcessor cp) {
        int[] p = (int[]) cp.getPixels();
        byte[] b = new byte[p.length * 3];
        for (int i = 0; i < p.length; i++) { b[3 * i] = (byte) (p[i] >> 16); b[3 * i + 1] = (byte) (p[i] >> 8); b[3 * i + 2] = (byte) p[i]; }
        return J.o("width", cp.getWidth(), "height", cp.getHeight(), "bitDepth", 24, "data", J.b64(b, "u8", b.length));
    }

    static Object imageJson(ImageProcessor ip) { return ip instanceof ColorProcessor ? rgbJson((ColorProcessor) ip) : J.image(ip); }

    /** One PlugInFilterRunner pass on one plane: the roi set, a snapshot taken for masking, the filter, the mask restored. */
    static ImageProcessor runDir(ImageProcessor in, String dir, Roi roi) throws Exception {
        ImageProcessor ip = in.duplicate();
        ImagePlus imp = new ImagePlus("t", ip);
        Shadows sh = new Shadows();
        sh.setup(dir, imp);
        Gen.runFilter(ip, roi, false, false, true, p -> sh.run(p));
        return ip;
    }

    static List<Roi> rois() {
        return Arrays.asList(null, new Roi(4, 3, 12, 9), new Roi(0, 0, 10, 8), new Roi(13, 9, 10, 8), new OvalRoi(3, 2, 14, 12), new Roi(0, 0, 23, 17));
    }

    static void shadows() throws Exception {
        int w = 23, h = 17;
        Object[][] kinds = {{"u8", 8}, {"u16", 16}, {"f32", 32}, {"rgb", 24}};
        for (Object[] k : kinds) {
            int bits = (Integer) k[1];
            ImageProcessor in = bits == 24 ? rgbImage(w, h, 5) : base(bits, w, h, 30 + bits);
            List<Object> cases = new ArrayList<>();
            for (String dir : DIRS) for (Roi roi : rois()) {
                Roi r = roi == null ? null : (Roi) roi.clone();
                ImageProcessor out = runDir(in, dir, r);
                Map<String, Object> c = J.o("params", J.o("dir", dir), "output", imageJson(out));
                if (r != null) c.put("roi", J.roi(r));
                cases.add(c);
            }
            new Fx("shade", "shadows_" + k[0], "shadows")
                .call("new Shadows().setup(dir, imp); PlugInFilterRunner stand-in (Gen.runFilter, SUPPORTS_MASKING): ip.convolve3x3(kernel)")
                .put("input", imageJson(in)).put("cases", cases).write();
        }
        // a stack: every plane processed (IJ.setupDialog answered Yes), the planes are independent
        for (int bits : new int[]{8, 16}) {
            List<Object> ins = new ArrayList<>(), outs = new ArrayList<>();
            ImageProcessor[] planes = {base(bits, w, h, 70), base(bits, w, h, 71), base(bits, w, h, 72)};
            for (ImageProcessor p : planes) ins.add(J.image(p));
            for (String dir : new String[]{"north", "southeast"}) {
                List<Object> os = new ArrayList<>();
                for (ImageProcessor p : planes) os.add(J.image(runDir(p, dir, new Roi(2, 2, 15, 11))));
                outs.add(J.o("params", J.o("dir", dir), "roi", J.roi(new Roi(2, 2, 15, 11)), "outputs", os));
            }
            new Fx("shade", "shadows_stack_" + Gen.bits(bits), "shadows").call("each plane of the stack through the same filter").put("inputs", ins).put("cases", outs).write();
        }
        // Shadows Demo: every iteration resets the snapshot, so the image the command leaves is the image it got
        ImageProcessor in = base(8, w, h, 33);
        ImageProcessor ip = in.duplicate();
        ImagePlus imp = new ImagePlus("t", ip);
        Shadows sh = new Shadows();
        int flags = sh.setup("demo", imp);
        Gen.runFilter(ip, null, false, true, true, p -> sh.run(p));
        // the stack refusal
        ImageStack stack = new ImageStack(w, h);
        stack.addSlice(base(8, w, h, 1)); stack.addSlice(base(8, w, h, 2));
        int stackFlag = new Shadows().setup("demo", new ImagePlus("s", stack));
        new Fx("shade", "shadows_demo", "shadowsDemo").call("Shadows(\"demo\"): 20 x 8 directions, ip.reset() after each; the result")
            .put("setupFlags", flags).put("stackSetupIsDone", stackFlag == ij.plugin.filter.PlugInFilter.DONE)
            .put("input", J.image(in)).put("output", J.image(ip)).write();
    }

    // ---------------------------------------------------------------- Fiji LUT files
    static void luts(String dir) throws Exception {
        File[] files = new File(dir).listFiles((d, n) -> n.endsWith(".lut"));
        Arrays.sort(files, Comparator.comparing(File::getName));
        List<Object> list = new ArrayList<>();
        for (File f : files) {
            String stem = f.getName().substring(0, f.getName().length() - 4);
            LUT lut = LutLoader.openLut(f.getAbsolutePath());
            if (lut == null) { list.add(J.o("file", f.getName(), "error", "openLut returned null")); continue; }
            byte[] r = new byte[256], g = new byte[256], b = new byte[256];
            lut.getReds(r); lut.getGreens(g); lut.getBlues(b);
            byte[] t = new byte[768];
            for (int i = 0; i < 256; i++) { t[3 * i] = r[i]; t[3 * i + 1] = g[i]; t[3 * i + 2] = b[i]; }
            list.add(J.o("file", f.getName(), "stem", stem, "menuName", stem.replace('_', ' '), "bytes", f.length(), "table", J.b64(t, "u8", 768)));
        }
        new Fx("shade", "fiji_luts", "fijiLuts").call("LutLoader.openLut(<Fiji 2.18 luts/file>): interleaved r,g,b of the 256 entries").put("luts", list).write();
    }

    // ---------------------------------------------------------------- Image > Color > Display LUTs
    /** Runs the jar's own macro (SimpleCommands "display": IJ.runMacroFile("ij.jar:ShowAllLuts")) and records the montage it builds. */
    static void displayLuts() throws Exception {
        System.setProperty("java.awt.headless", "false");
        new ij.ImageJ(ij.ImageJ.NO_SHOW);
        Prefs.blackBackground = true;
        IJ.runMacroFile("ij.jar:ShowAllLuts", null);
        ImagePlus imp = WindowManager.getCurrentImage();
        if (imp == null) throw new IllegalStateException("no montage");
        ImageProcessor ip = imp.getProcessor();
        java.util.List<Object> names = new ArrayList<>();
        for (String n : IJ.getLuts()) names.add(n);
        new Fx("shade", "display_luts", "displayLuts").call("IJ.runMacroFile(\"ij.jar:ShowAllLuts\") with no luts folder: the 12 built-in tables; getList(\"LUTs\") = IJ.getLuts()")
            .put("title", imp.getTitle()).put("luts", names).put("output", rgbJson((ColorProcessor) ip.convertToRGB())).write();
        imp.changes = false; imp.close();
    }
}
