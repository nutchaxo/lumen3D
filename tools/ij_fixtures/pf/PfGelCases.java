import ij.*;
import ij.gui.*;
import ij.measure.*;
import ij.plugin.GelAnalyzer;
import ij.process.*;
import java.awt.Rectangle;
import java.awt.event.MouseEvent;
import java.util.*;

/** Analyze > Gels: Select First / Next Lane, Plot Lanes, Re-plot, the operator's lines and wand clicks on the plot, Label Peaks, Options. */
final class PfGelCases {
    static final int[] LANES_X = {8, 44, 80};
    static final int LANE_W = 28, LANE_Y = 10, LANE_H = 90;

    /** A seeded gel: light background, three dark bands per lane (amplitudes differ per lane), a taper at the lane edges, noise. */
    static ImageProcessor gel(int bits, boolean transposed, long seed) {
        int w = 150, h = 110;
        if (transposed) { int t = w; w = h; h = t; }
        Random rnd = new Random(seed);
        double[] centres = {28, 52, 70}, sigmas = {4, 5, 3};
        double[][] amp = {{90, 60, 30}, {70, 100, 20}, {40, 50, 110}};
        double[][] v = new double[h][w];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            // lanes run along "u" (the long axis): vertical lanes: u = y, lane index from x; horizontal: u = x, lane from y
            int a = transposed ? y : x, u = transposed ? x : y;
            double val = 215;
            for (int l = 0; l < LANES_X.length; l++) {
                int rel = a - LANES_X[l];
                if (rel < 0 || rel >= LANE_W) continue;
                double taper = 0.5 - 0.5 * Math.cos(2 * Math.PI * (rel + 0.5) / LANE_W);
                taper = 0.35 + 0.65 * taper;
                for (int k = 0; k < 3; k++) {
                    double d = (u - centres[k]) / sigmas[k];
                    val -= amp[l][k] * taper * Math.exp(-0.5 * d * d);
                }
            }
            val += rnd.nextInt(7) - 3;
            v[y][x] = Math.max(0, Math.min(255, Math.rint(val)));
        }
        if (bits == 8) {
            ByteProcessor ip = new ByteProcessor(w, h);
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) ip.set(x, y, (int) v[y][x]);
            return ip;
        }
        if (bits == 16) {
            ShortProcessor ip = new ShortProcessor(w, h);
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) ip.set(x, y, (int) (v[y][x] * 180 + rnd.nextInt(90)));
            return ip;
        }
        FloatProcessor ip = new FloatProcessor(w, h);
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) ip.setf(x, y, (float) (v[y][x] * 0.37 + rnd.nextInt(100) / 100.0));
        return ip;
    }

    static void options(double vs, double hs, boolean od, boolean label, boolean invert) {
        String o = "vertical=" + vs + " horizontal=" + hs + (od ? " uncalibrated" : "") + (label ? " label" : "") + (invert ? " invert" : "");
        IJ.run("Gel Analyzer Options...", o);
    }

    static ImagePlus plotsOf(String shortTitle) {
        ImagePlus p = WindowManager.getCurrentImage();
        if (p == null || !p.getTitle().startsWith("Plots of")) {
            int[] ids = WindowManager.getIDList();
            if (ids != null) for (int id : ids) { ImagePlus i = WindowManager.getImage(id); if (i != null && i.getTitle().equals("Plots of " + shortTitle)) p = i; }
        }
        return p;
    }

    static void reset() throws Exception { IJ.run("Reset"); }

    static Map<String, Object> step(String cmd, Rectangle r) { return r == null ? J.o("cmd", cmd) : J.o("cmd", cmd, "x", r.x, "y", r.y, "w", r.width, "h", r.height); }

    /** Runs one gel analysis: lanes (a rectangle per lane), the last one handed to "Plot Lanes". Returns the plots image. */
    static ImagePlus plot(Fx f, ImagePlus imp, boolean horizontal, int nLanes, List<Object> steps) throws Exception {
        GelAnalyzer.class.getName();
        PfGelMain.set(null, GelAnalyzer.class, "showLaneDialog", false);
        for (int i = 0; i < nLanes; i++) {
            Rectangle r = horizontal ? new Rectangle(10, LANES_X[i], 90, LANE_W) : new Rectangle(LANES_X[i], LANE_Y, LANE_W, LANE_H);
            // a horizontal lane is a selection more than twice as wide as tall: 100x28 is not (3.57 >= 2 is: int division 100/28 = 3)
            imp.setRoi(r.x, r.y, r.width, r.height);
            String cmd = i == 0 ? "Select First Lane" : i == nLanes - 1 ? "Plot Lanes" : "Select Next Lane";
            if (nLanes == 1) cmd = "Select First Lane";
            IJ.run(imp, cmd, "");
            steps.add(step(cmd, r));
        }
        if (nLanes == 1) { IJ.run(imp, "Plot Lanes", ""); steps.add(step("Plot Lanes", null)); }
        return plotsOf(imp.getShortTitle());
    }

    static Map<String, Object> plotRecord(ImagePlus plots) throws Exception {
        Map<String, Object> m = PfGelMain.imageOf(plots);
        m.put("plotHeight", PfGelMain.get(null, GelAnalyzer.class, "plotHeight"));
        m.put("saveNLanes", PfGelMain.get(null, GelAnalyzer.class, "saveNLanes"));
        m.put("isVertical", PfGelMain.get(null, GelAnalyzer.class, "isVertical"));
        java.awt.FontMetrics fm = plots.getProcessor().getFontMetrics();
        m.put("titleStringWidth", fm.stringWidth(plots.getTitle()));
        return m;
    }

    interface Setup { void apply(); }

    static void gelCase(String name, int bits, boolean horizontal, int nLanes, double vs, double hs, boolean od, boolean label, boolean invert, boolean peaks, boolean calibrated) {
        PfGelMain.kase("gel", name, "gelPlot", f -> {
            ImageProcessor src = gel(bits, horizontal, 1000 + bits + (horizontal ? 7 : 0));
            ImagePlus imp = new ImagePlus("gel" + name + ".tif", src.duplicate());
            if (calibrated) { Calibration c = imp.getCalibration(); c.pixelWidth = 0.5; c.pixelHeight = 0.5; c.setUnit("mm"); }
            IJ.run(imp, "Reset", "");
            options(vs, hs, od, label, invert);
            f.put("input", J.image(src));
            f.put("title", imp.getTitle());
            f.put("calPixel", calibrated ? 0.5 : 1.0);
            f.put("options", J.o("vertical", vs, "horizontal", hs, "uncalibratedOD", od, "label", label, "invert", invert));
            // the Java machine's screen limits the plot width ("plotWidth>screen.width-screen.width/6")
            f.put("screenWidth", IJ.getScreenSize().width);
            List<Object> steps = new ArrayList<>();
            ImagePlus plots = plot(f, imp, horizontal, nLanes, steps);
            f.put("steps", steps);
            f.put("plot", plotRecord(plots));
            // Re-plot Lanes: the same plot again
            IJ.run(imp, "Re-plot Lanes", "");
            ImagePlus plots2 = WindowManager.getCurrentImage();
            f.put("replotEqual", java.util.Arrays.equals((byte[]) plots.getProcessor().getPixels(), (byte[]) plots2.getProcessor().getPixels()));
            if (peaks) peakStage(f, plots2, label, steps);
            imp.changes = false; plots.changes = false; plots2.changes = false;
        });
    }

    /** The operator's part: close the peaks with the straight-line tool, measure each with the wand, label the peaks. */
    static void peakStage(Fx f, ImagePlus plots, boolean percent, List<Object> steps) throws Exception {
        ImageCanvas ic = plots.getCanvas();
        int plotHeight = (Integer) PfGelMain.get(null, GelAnalyzer.class, "plotHeight");
        int nLanes = (Integer) PfGelMain.get(null, GelAnalyzer.class, "saveNLanes");
        double xScale = (double) plots.getWidth() / LANE_H;
        int top0 = 16;
        List<Object> lines = new ArrayList<>(), clicks = new ArrayList<>(), areas = new ArrayList<>();
        Toolbar.getInstance().setTool(Toolbar.LINE);
        int[] valleyIdx = {30, 51};
        int[] centreIdx = {18, 42, 60};
        for (int lane = 0; lane < nLanes; lane++) {
            int top = lane * plotHeight + top0, base = top + plotHeight;
            for (int vj : valleyIdx) {
                int x = (int) (vj * xScale + 0.5);
                plots.setRoi(new Line(x, top, x, base));
                ic.mouseReleased(PfGelMain.mouse(ic, MouseEvent.MOUSE_RELEASED, x, base));
                lines.add(new int[]{x, top, x, base});
            }
        }
        f.put("lines", lines);
        f.put("afterLines", J.image(plots.getProcessor()));
        Toolbar.getInstance().setTool(Toolbar.WAND);
        ResultsTable.getResultsTable().reset();
        for (int lane = 0; lane < nLanes; lane++) {
            int base = lane * plotHeight + top0 + plotHeight;
            for (int cj : centreIdx) {
                int x = (int) (cj * xScale + 0.5), y = base - 3;
                ic.mousePressed(PfGelMain.mouse(ic, MouseEvent.MOUSE_PRESSED, x, y));
                clicks.add(new int[]{x, y});
                ResultsTable rt = ResultsTable.getResultsTable();
                Roi roi = plots.getRoi();
                Rectangle b = roi == null ? null : roi.getBounds();
                areas.add(J.o("area", rt.size() == 0 ? null : (Object) rt.getValue("Area", rt.size() - 1), "bounds", b == null ? null : new int[]{b.x, b.y, b.width, b.height},
                    "type", roi == null ? -1 : roi.getType(), "length", roi == null ? 0.0 : roi.getLength()));
            }
        }
        f.put("clicks", clicks);
        f.put("measured", areas);
        f.put("results", PfGelMain.table(ResultsTable.getResultsTable(), "Area"));
        plots.deleteRoi();
        IJ.run(plots, "Label Peaks", "");
        f.put("labelled", J.image(plots.getProcessor()));
        ResultsTable rt = ResultsTable.getResultsTable();
        f.put("percentTable", PfGelMain.table(rt, "Area", "Percent"));
        plots.getProcessor().setFont(new java.awt.Font("SansSerif", java.awt.Font.PLAIN, 9));
        java.awt.FontMetrics fm = plots.getProcessor().getFontMetrics();
        List<Object> widths = new ArrayList<>();
        for (char c = 32; c < 127; c++) widths.add(fm.charWidth(c));
        f.put("font9Widths", widths);
    }

    /** FontMetrics of the fonts the gel plots and the surface plot draw with: advances of 32..126 and the line height. */
    static void fontMetrics() {
        PfGelMain.kase("gel", "fontmetrics", "fontMetrics", f -> {
            ImageProcessor ip = new ByteProcessor(10, 10);
            Map<String, Object> o = new LinkedHashMap<>();
            for (int size : new int[]{9, 12, 14}) {
                ip.setFont(new java.awt.Font("SansSerif", java.awt.Font.PLAIN, size));
                java.awt.FontMetrics fm = ip.getFontMetrics();
                List<Object> w = new ArrayList<>();
                for (char c = 32; c < 127; c++) w.add(fm.charWidth(c));
                o.put("size" + size, J.o("widths", w, "height", fm.getHeight(), "ascent", fm.getAscent(), "descent", fm.getDescent()));
            }
            f.put("fonts", o);
        });
    }

    static void run() {
        fontMetrics();
        gelCase("vertical_default", 8, false, 3, 1, 1, false, true, true, true, false);
        gelCase("vertical_noinvert", 8, false, 3, 1, 1, false, true, false, false, false);
        gelCase("vertical_od8", 8, false, 3, 1, 1, true, true, true, true, false);
        gelCase("vertical_od16", 16, false, 3, 1, 1, true, false, true, false, false);
        gelCase("vertical_16bit", 16, false, 3, 1, 1, false, true, true, false, false);
        gelCase("vertical_32bit", 32, false, 2, 1, 1, false, true, true, false, false);
        gelCase("vertical_scales", 8, false, 3, 1.5, 0.8, false, true, true, true, false);
        gelCase("vertical_calibrated_size", 8, false, 3, 1, 1, false, true, true, false, true);
        gelCase("vertical_single_lane", 8, false, 1, 1, 1, false, true, true, false, false);
        gelCase("horizontal_default", 8, true, 3, 1, 1, false, true, true, true, false);
        gelCase("horizontal_od16", 16, true, 3, 1, 1, true, true, true, false, false);
    }
}
