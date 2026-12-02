import ij.*;
import ij.gui.*;
import ij.measure.*;
import ij.process.*;
import java.util.*;

/** Analyze > Tools > Analyze Line Graph: seeded line graphs (dark curves on white), threshold / selection / calibration variants. */
final class PfLineCases {
    /** Two thick curves that cross, a gap in the first one, a short third curve; background 255. */
    static ImageProcessor graph(int bits, boolean inverted) {
        int w = 120, h = 140;
        ByteProcessor ip = new ByteProcessor(w, h);
        ip.setColor(255); ip.fill();
        for (int x = 5; x < 115; x++) {
            if (x > 52 && x < 60) continue;                       // a gap
            int y = (int) Math.round(55 + 30 * Math.sin(x / 12.0));
            for (int t = -1; t <= 1; t++) ip.set(x, y + t, 20);
        }
        for (int x = 8; x < 110; x++) {
            int y = (int) Math.round(120 - x * 0.45);
            for (int t = 0; t <= 1; t++) ip.set(x, y + t, 60);
        }
        for (int x = 70; x < 100; x++) ip.set(x, 125, 0);
        if (inverted) { ip.invert(); }
        if (bits == 8) return ip;
        if (bits == 16) { ShortProcessor sp = new ShortProcessor(w, h); for (int i = 0; i < w * h; i++) sp.set(i, ((byte[]) ip.getPixels())[i] & 255); for (int i = 0; i < w * h; i++) sp.set(i, sp.get(i) * 200); sp.resetMinAndMax(); return sp; }
        FloatProcessor fp = new FloatProcessor(w, h);
        for (int i = 0; i < w * h; i++) fp.setf(i, (((byte[]) ip.getPixels())[i] & 255) * 0.5f - 20f);
        fp.resetMinAndMax();
        return fp;
    }

    static List<Object> curves(ImagePlus plot) throws Exception {
        PlotWindow pw = (PlotWindow) plot.getWindow();
        Plot p = pw.getPlot();
        ResultsTable rt = p.getResultsTable();
        List<Object> cols = new ArrayList<>();
        String[] heads = rt.getHeadings();
        for (String hd : heads) {
            if (hd == null || hd.trim().isEmpty() || hd.equals(" ")) continue;
            double[] v = new double[rt.size()];
            for (int i = 0; i < v.length; i++) v[i] = rt.getValue(hd, i);
            cols.add(J.o("name", hd, "values", v));
        }
        return cols;
    }

    interface Setup { void apply(ImagePlus imp); }

    static void lineCase(String name, int bits, boolean inverted, Setup setup) {
        PfGelMain.kase("line", name, "lineGraph", f -> {
            ImageProcessor src = graph(bits, inverted);
            ImagePlus imp = new ImagePlus("graph.tif", src.duplicate());
            if (inverted && bits == 8) imp.getProcessor().invertLut();
            if (setup != null) setup.apply(imp);
            f.put("input", J.image(imp.getProcessor()));
            f.put("invertedLut", imp.isInvertedLut());
            Roi r = imp.getRoi();
            if (r != null) f.put("roi", J.roi(r));
            ImageProcessor ip = imp.getProcessor();
            f.put("minThreshold", ip.getMinThreshold() == ImageProcessor.NO_THRESHOLD ? null : (Object) ip.getMinThreshold());
            f.put("maxThreshold", ip.getMaxThreshold() == ImageProcessor.NO_THRESHOLD ? null : (Object) ip.getMaxThreshold());
            f.put("displayMin", ip.getMin());
            f.put("displayMax", ip.getMax());
            Calibration c = imp.getCalibration();
            f.put("cal", J.o("pixelWidth", c.pixelWidth, "pixelHeight", c.pixelHeight, "xOrigin", c.xOrigin, "yOrigin", c.yOrigin, "unit", c.getUnit(), "invertY", c.getInvertY()));
            int before = WindowManager.getImageCount();
            IJ.run(imp, "Analyze Line Graph", "");
            ImagePlus plot = WindowManager.getCurrentImage();
            if (plot == null || plot == imp || !(plot.getWindow() instanceof PlotWindow)) { f.put("result", J.o("none", true)); return; }
            f.put("title", plot.getTitle());
            f.put("columns", curves(plot));
            Plot p = ((PlotWindow) plot.getWindow()).getPlot();
            f.put("result", J.o("none", false));
            plot.changes = false; imp.changes = false;
        });
    }

    static void run() {
        lineCase("dark_on_white", 8, false, null);
        lineCase("threshold", 8, false, imp -> imp.getProcessor().setThreshold(0, 70, ImageProcessor.NO_LUT_UPDATE));
        lineCase("inverted_lut", 8, true, null);
        lineCase("rect_selection", 8, false, imp -> imp.setRoi(new Roi(20, 30, 70, 80)));
        lineCase("oval_selection", 8, false, imp -> imp.setRoi(new OvalRoi(10, 20, 100, 100)));
        lineCase("calibrated", 8, false, imp -> { Calibration c = imp.getCalibration(); c.pixelWidth = 0.5; c.pixelHeight = 0.25; c.xOrigin = 10; c.yOrigin = 5; c.setUnit("um"); });
        lineCase("calibrated_inverty", 8, false, imp -> { Calibration c = imp.getCalibration(); c.pixelWidth = 2; c.pixelHeight = 2; c.setUnit("mm"); c.setInvertY(true); });
        lineCase("u16", 16, false, null);
        lineCase("u16_threshold", 16, false, imp -> imp.getProcessor().setThreshold(0, 12000, ImageProcessor.NO_LUT_UPDATE));
        lineCase("f32", 32, false, null);
    }
}
