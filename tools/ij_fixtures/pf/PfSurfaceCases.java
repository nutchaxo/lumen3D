import ij.*;
import ij.gui.*;
import ij.measure.*;
import ij.process.*;
import java.awt.image.IndexColorModel;
import java.util.*;

/** Analyze > Surface Plot: the rendered plot (pixels + LUT) of seeded images with every option of the dialog. */
final class PfSurfaceCases {
    static ImageProcessor blobs(int bits, int w, int h, long seed) {
        Random rnd = new Random(seed);
        double[][] c = new double[5][4];
        for (double[] b : c) { b[0] = rnd.nextDouble() * w; b[1] = rnd.nextDouble() * h; b[2] = 5 + rnd.nextDouble() * 12; b[3] = 60 + rnd.nextDouble() * 190; }
        double[][] v = new double[h][w];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            double s = 12;
            for (double[] b : c) { double dx = x - b[0], dy = y - b[1]; s += b[3] * Math.exp(-(dx * dx + dy * dy) / (2 * b[2] * b[2])); }
            v[y][x] = Math.min(255, Math.rint(s + rnd.nextInt(5)));
        }
        if (bits == 8) { ByteProcessor ip = new ByteProcessor(w, h); for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) ip.set(x, y, (int) v[y][x]); return ip; }
        if (bits == 16) { ShortProcessor ip = new ShortProcessor(w, h); for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) ip.set(x, y, (int) (v[y][x] * 120)); ip.resetMinAndMax(); return ip; }
        FloatProcessor ip = new FloatProcessor(w, h); for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) ip.setf(x, y, (float) (v[y][x] * 0.31 - 7)); ip.resetMinAndMax(); return ip;
    }

    interface Setup { void apply(ImagePlus imp); }

    static void surfaceCase(String name, int bits, String opts, Setup setup) {
        PfGelMain.kase("surface", name, "surfacePlot", f -> {
            ImageProcessor src = blobs(bits, 90, 70, 77 + bits);
            ImagePlus imp = new ImagePlus("blobs.tif", src.duplicate());
            if (setup != null) setup.apply(imp);
            ImageProcessor ip = imp.getProcessor();
            f.put("input", J.image(ip));
            f.put("options", opts);
            f.put("invertedLut", imp.isInvertedLut());
            f.put("displayMin", ip.getMin());
            f.put("displayMax", ip.getMax());
            Roi r = imp.getRoi();
            if (r != null) f.put("roi", J.roi(r));
            IJ.run(imp, "Surface Plot...", opts);
            ImagePlus out = WindowManager.getCurrentImage();
            if (out == null || out == imp) throw new IllegalStateException("no plot");
            ImageProcessor op = out.getProcessor();
            Map<String, Object> m;
            if (op.getBitDepth() == 24) {
                // a colour LUT with Draw Axis: convertToRGB, the plot is 24-bit; stored as its three 8-bit planes
                int n = op.getWidth() * op.getHeight();
                byte[] pr = new byte[n], pg = new byte[n], pb = new byte[n];
                ((ColorProcessor) op).getRGB(pr, pg, pb);
                m = J.o("width", op.getWidth(), "height", op.getHeight(), "bitDepth", 24, "planes", new Object[]{J.b64(pr, "u8", n), J.b64(pg, "u8", n), J.b64(pb, "u8", n)});
            } else m = J.image(op);
            m.put("title", out.getTitle());
            m.put("nSlices", out.getStackSize());
            m.put("lut", lutOf(op));
            f.put("plot", m);
            if (out.getStackSize() > 1) {
                List<Object> all = new ArrayList<>();
                for (int i = 1; i <= out.getStackSize(); i++) all.add(J.image(out.getStack().getProcessor(i)));
                f.put("stackPlots", all);
            }
            out.changes = false; imp.changes = false;
        });
    }

    static int[] lutOf(ImageProcessor ip) {
        if (ip.getBitDepth() == 24) return null;
        IndexColorModel cm = (IndexColorModel) ip.getColorModel();
        byte[] r = new byte[256], g = new byte[256], b = new byte[256];
        cm.getReds(r); cm.getGreens(g); cm.getBlues(b);
        int[] all = new int[768];
        for (int i = 0; i < 256; i++) { all[i] = r[i] & 255; all[256 + i] = g[i] & 255; all[512 + i] = b[i] & 255; }
        return all;
    }

    /** A 3-slice stack answered "Process all 3 images?" with Yes: one plot per slice. */
    static void stackCase() {
        PfGelMain.kase("surface", "stack", "surfacePlot", f -> {
            ImageStack st = new ImageStack(60, 50);
            for (int i = 0; i < 3; i++) st.addSlice("s" + (i + 1), blobs(8, 60, 50, 300 + i));
            ImagePlus imp = new ImagePlus("stk.tif", st);
            f.put("input", J.image(st.getProcessor(1)));
            f.put("slices", 3);
            List<Object> ins = new ArrayList<>();
            for (int i = 1; i <= 3; i++) ins.add(J.image(st.getProcessor(i)));
            f.put("inputs", ins);
            f.put("options", "polygon=100 shade smooth stack");
            f.put("displayMin", 0.0); f.put("displayMax", 255.0); f.put("invertedLut", false);
            IJ.run(imp, "Surface Plot...", "polygon=100 shade smooth stack");
            ImagePlus out = WindowManager.getCurrentImage();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("title", out.getTitle()); m.put("nSlices", out.getStackSize());
            List<Object> all = new ArrayList<>();
            for (int i = 1; i <= out.getStackSize(); i++) all.add(J.image(out.getStack().getProcessor(i)));
            m.put("planes", all);
            m.put("width", out.getWidth()); m.put("height", out.getHeight());
            f.put("plot", m);
            out.changes = false; imp.changes = false;
        });
    }

    static void run() {
        stackCase();
        String base = "polygon=100 shade smooth";
        surfaceCase("noaxis", 8, base, null);
        surfaceCase("noaxis_nosmooth", 8, "polygon=100 shade", null);
        surfaceCase("axis", 8, base + " draw_axis", null);
        surfaceCase("wireframe_shade", 8, base + " draw_wireframe", null);
        surfaceCase("wireframe_only", 8, "polygon=100 draw_wireframe smooth", null);
        surfaceCase("blackfill", 8, base + " fill", null);
        surfaceCase("source_lighter", 8, base + " source", null);
        surfaceCase("one_polygon", 8, base + " one", null);
        surfaceCase("polygons_50", 8, "polygon=50 shade smooth", null);
        surfaceCase("polygons_200", 8, "polygon=200 shade smooth", null);
        surfaceCase("roi_rect", 8, base, imp -> imp.setRoi(new Roi(10, 8, 60, 50)));
        surfaceCase("u16", 16, base, null);
        surfaceCase("u16_window", 16, base, imp -> imp.setDisplayRange(2000, 20000));
        surfaceCase("f32", 32, base, null);
        surfaceCase("inverted_lut", 8, base, imp -> imp.getProcessor().invertLut());
        surfaceCase("fire_lut_noaxis", 8, base, imp -> IJ.run(imp, "Fire", ""));
        surfaceCase("axis_u16", 16, base + " draw_axis", null);
        surfaceCase("axis_blackfill_wireframe", 8, base + " draw_axis fill draw_wireframe", null);
        surfaceCase("fire_axis", 8, base + " draw_axis", imp -> IJ.run(imp, "Fire", ""));
        surfaceCase("fire_axis_blackfill_wireframe", 8, base + " draw_axis fill draw_wireframe", imp -> IJ.run(imp, "Fire", ""));
        surfaceCase("fire_axis_u16_sourcelighter", 16, base + " draw_axis source", imp -> IJ.run(imp, "Fire", ""));
        surfaceCase("inverted_lut_axis", 8, base + " draw_axis", imp -> imp.getProcessor().invertLut());
        surfaceCase("axis_calibrated", 8, base + " draw_axis", imp -> { Calibration c = imp.getCalibration(); c.pixelWidth = 0.5; c.pixelHeight = 0.5; c.setUnit("um"); });
    }
}
