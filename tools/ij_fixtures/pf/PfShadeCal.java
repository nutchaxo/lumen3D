import ij.*;
import ij.gui.*;
import ij.measure.Calibration;
import ij.process.*;
import java.util.*;

/** PF lane shade, part 2: Analyze > Tools > Calibration Bar (the real ij.plugin.CalibrationBar through IJ.run with macro options) and Analyze > Label. */
public class PfShadeCal {
    static String hex(java.awt.Color c) { return c == null ? null : String.format("#%02x%02x%02x", c.getRed(), c.getGreen(), c.getBlue()); }

    static Map<String, Object> roiJson(Roi r) {
        Map<String, Object> m = J.o("cls", r.getClass().getSimpleName(), "name", r.getName());
        java.awt.Rectangle b = r.getBounds();
        m.put("x", b.x); m.put("y", b.y); m.put("w", b.width); m.put("h", b.height);
        m.put("stroke", hex(r.getStrokeColor())); m.put("fill", hex(r.getFillColor())); m.put("width", r.getStrokeWidth());
        if (r instanceof Line) { Line l = (Line) r; m.put("x1", l.x1d); m.put("y1", l.y1d); m.put("x2", l.x2d); m.put("y2", l.y2d); }
        if (r instanceof TextRoi) {
            TextRoi t = (TextRoi) r;
            m.put("text", t.getText().replaceAll("\n$", "")); m.put("fontSize", t.getCurrentFont().getSize()); m.put("fontStyle", t.getCurrentFont().getStyle());
        }
        return m;
    }

    static ImagePlus calImage(int bits, int w, int h, double min, double max, String lut) {
        ImageProcessor ip = Gen.tex(bits, w, h, 100 + bits);
        ImagePlus imp = new ImagePlus("src" + bits, ip);
        // the table first, the range after it: setMinAndMax stretches the table the processor holds (ByteProcessor); a LUT command given after the
        // range installs a fresh, unstretched table, which is not the state the Studio's "range + table" describes
        if (lut != null) IJ.run(imp, lut, "");
        if (!(bits == 8 && min == 0 && max == 255)) ip.setMinAndMax(min, max);
        return imp;
    }

    @SuppressWarnings("unchecked")
    static void calBar() throws Exception {
        String base = "location=[Upper Right] fill=White label=Black number=5 decimal=0 font=12 zoom=1";
        Object[][] cases = {
            {"u8_default_overlay", 8, 0.0, 255.0, null, null, null, base + " overlay"},
            {"u8_range_overlay", 8, 50.0, 200.0, null, null, null, base + " overlay"},
            {"u8_fire_lowerleft", 8, 0.0, 255.0, "Fire", null, null, "location=[Lower Left] fill=Black label=White number=6 decimal=1 font=14 zoom=1.5 bold overlay show"},
            {"u8_lowerright_zoom2", 8, 10.0, 240.0, "Ice", null, null, "location=[Lower Right] fill=[Light Gray] label=Red number=3 decimal=0 font=10 zoom=2 overlay"},
            {"u8_upperleft_small_font", 8, 0.0, 255.0, null, null, null, "location=[Upper Left] fill=[Dark Gray] label=Yellow number=5 decimal=0 font=8 zoom=1 overlay"},
            {"u8_fill_none", 8, 0.0, 255.0, null, null, null, "location=[Upper Left] fill=None label=Green number=4 decimal=0 font=12 zoom=1 overlay"},
            {"u8_label_none", 8, 0.0, 255.0, null, null, null, "location=[Upper Right] fill=Blue label=None number=5 decimal=0 font=12 zoom=1 overlay"},
            {"u8_one_label", 8, 0.0, 255.0, null, null, null, "location=[Upper Right] fill=White label=Black number=1 decimal=2 font=12 zoom=1 overlay"},
            {"u8_two_labels", 8, 0.0, 255.0, null, null, null, "location=[Upper Right] fill=White label=Black number=2 decimal=0 font=12 zoom=1 overlay"},
            {"u16_range_fire", 16, 100.0, 900.0, "Fire", null, null, base + " overlay show"},
            {"u16_full_spectrum", 16, 0.0, 65535.0, "Spectrum", null, null, "location=[Upper Right] fill=White label=Black number=7 decimal=3 font=12 zoom=1 overlay"},
            {"f32_range", 32, -1.5, 7.5, "Grays", null, null, "location=[Upper Right] fill=White label=Black number=5 decimal=2 font=12 zoom=1 overlay show"},
            {"f32_inverted", 32, 0.0, 1.0, "Grays", null, null, "location=[Upper Right] fill=White label=Black number=3 decimal=2 font=12 zoom=1 overlay"},
            {"u8_calibrated_line", 8, 0.0, 255.0, null, new Object[]{Calibration.STRAIGHT_LINE, new double[]{0, 0.5}, "OD"}, null, base + " overlay show"},
            {"u8_calibrated_line_int", 8, 0.0, 255.0, null, new Object[]{Calibration.STRAIGHT_LINE, new double[]{0, 2}, "mm"}, null, base + " overlay show"},
            {"u16_calibrated_poly", 16, 0.0, 1000.0, null, new Object[]{Calibration.POLY2, new double[]{1.5, 0.25, 0.001}, "units"}, null, base + " overlay show"},
            {"u8_selection", 8, 0.0, 255.0, null, null, new Roi(20, 15, 40, 30), "location=[At Selection] fill=White label=Black number=5 decimal=0 font=12 zoom=1 overlay"},
            {"u8_selection_other_location", 8, 0.0, 255.0, null, null, new Roi(20, 15, 40, 30), base + " overlay"},
            {"u8_flatten", 8, 0.0, 255.0, null, null, new Roi(20, 15, 40, 30), base},
            {"u8_separate", 8, 0.0, 255.0, null, null, null, "location=[Separate Image] fill=White label=Black number=5 decimal=0 font=12 zoom=1"},
            {"u8_separate_fill_none", 8, 0.0, 255.0, null, null, null, "location=[Separate Image] fill=None label=Black number=5 decimal=0 font=12 zoom=1"},
        };
        List<Object> out = new ArrayList<>();
        for (Object[] c : cases) {
            String name = (String) c[0];
            int bits = (Integer) c[1];
            ImagePlus imp = calImage(bits, 120, 90, (Double) c[2], (Double) c[3], (String) c[4]);
            if (name.equals("f32_inverted")) IJ.run(imp, "Invert LUT", "");
            if (c[5] != null) { Object[] f = (Object[]) c[5]; imp.getCalibration().setFunction((Integer) f[0], (double[]) f[1], (String) f[2]); }
            if (c[6] != null) imp.setRoi((Roi) ((Roi) c[6]).clone());
            imp.show();
            IJ.run(imp, "Calibration Bar...", (String) c[7]);
            Map<String, Object> rec = J.o("name", name, "bits", bits, "options", c[7], "displayMin", imp.getDisplayRangeMin(), "displayMax", imp.getDisplayRangeMax(),
                "invertedLut", imp.isInvertedLut(), "roiAfter", imp.getRoi() != null);
            ImageProcessor ip = imp.getProcessor();
            java.awt.image.IndexColorModel cm = (java.awt.image.IndexColorModel) ip.getCurrentColorModel();
            byte[] r = new byte[256], g = new byte[256], b = new byte[256];
            cm.getReds(r); cm.getGreens(g); cm.getBlues(b);
            byte[] t = new byte[768];
            for (int i = 0; i < 256; i++) { t[3 * i] = r[i]; t[3 * i + 1] = g[i]; t[3 * i + 2] = b[i]; }
            rec.put("currentColorModel", J.b64(t, "u8", 768));
            Overlay ov = imp.getOverlay();
            List<Object> items = new ArrayList<>();
            if (ov != null) for (int i = 0; i < ov.size(); i++) items.add(roiJson(ov.get(i)));
            rec.put("overlay", items);
            rec.put("isCalibrationBar", ov != null && ov.isCalibrationBar());
            // widths of the label strings and the line height of the font the plugin used (Java's SansSerif of this machine)
            Map<String, Object> widths = new LinkedHashMap<>();
            int fh = 0, fa = 0;
            for (Object o : items) {
                Map<String, Object> m = (Map<String, Object>) o;
                if (!"TextRoi".equals(m.get("cls"))) continue;
                java.awt.Font f = new java.awt.Font("SansSerif", (Integer) m.get("fontStyle"), (Integer) m.get("fontSize"));
                java.awt.image.BufferedImage bi = new java.awt.image.BufferedImage(1, 1, java.awt.image.BufferedImage.TYPE_INT_RGB);
                java.awt.Graphics gg = bi.getGraphics(); gg.setFont(f);
                java.awt.FontMetrics fm = gg.getFontMetrics(f);
                widths.put((String) m.get("text"), fm.stringWidth((String) m.get("text")));
                fh = fm.getHeight(); fa = fm.getAscent();
            }
            rec.put("stringWidths", widths); rec.put("fontHeight", fh); rec.put("fontAscent", fa);
            ImagePlus cur = WindowManager.getCurrentImage();
            if (cur != null && cur != imp) {
                ImageProcessor cp = cur.getProcessor();
                rec.put("newImage", J.o("title", cur.getTitle(), "type", cur.getType(), "width", cur.getWidth(), "height", cur.getHeight(), "overlay", cur.getOverlay() != null,
                    "firstPixel", cp.getPixel(0, 0) & 0xffffff));
            }
            out.add(rec);
            ImagePlus c2;
            while ((c2 = WindowManager.getCurrentImage()) != null) { c2.changes = false; c2.close(); }
            imp.changes = false; imp.close();
        }
        new Fx("shade", "calibration_bar", "calibrationBar").call("IJ.run(imp, \"Calibration Bar...\", options) with a macro options string: the overlay elements and the new images")
            .put("createImageRgbFill", IJ.createImage("t", "RGB", 3, 3, 1).getProcessor().getPixel(0, 0) & 0xffffff).put("cases", out).write();
    }

    // ---------------------------------------------------------------- Analyze > Label
    static Object imgJson(ImageProcessor ip) {
        if (ip instanceof ColorProcessor) return PfShade.rgbJson((ColorProcessor) ip);
        return J.image(ip);
    }

    /** Label through IJ.run (macro mode) after `measures` Measure commands: outline of the selection + its count at its centre, in the pixels. */
    static void label() throws Exception {
        Object[][] cases = {
            {"u8_rect", 8, new Roi(20, 15, 40, 30), 1, new int[]{255, 255, 255}, new int[]{0, 0, 0}},
            {"u8_rect_big_counter3", 8, new Roi(10, 8, 70, 60), 3, new int[]{255, 255, 255}, new int[]{0, 0, 0}},
            {"u8_oval", 8, new OvalRoi(30, 20, 36, 28), 2, new int[]{255, 255, 255}, new int[]{0, 0, 0}},
            {"u8_equal_colors", 8, new Roi(20, 15, 40, 30), 1, new int[]{255, 255, 255}, new int[]{255, 255, 255}},
            {"u8_gray_colors", 8, new Roi(20, 15, 40, 30), 12, new int[]{200, 200, 200}, new int[]{30, 30, 30}},
            {"u16_rect", 16, new Roi(20, 15, 40, 30), 1, new int[]{255, 255, 255}, new int[]{0, 0, 0}},
            {"f32_rect", 32, new Roi(20, 15, 40, 30), 7, new int[]{255, 255, 255}, new int[]{0, 0, 0}},
            {"rgb_rect", 24, new Roi(20, 15, 40, 30), 1, new int[]{255, 0, 0}, new int[]{0, 0, 255}},
            {"u8_polygon", 8, new PolygonRoi(new int[]{20, 70, 50, 25}, new int[]{15, 20, 60, 50}, 4, Roi.POLYGON), 5, new int[]{255, 255, 255}, new int[]{0, 0, 0}},
            {"u8_line", 8, new Line(10, 10, 70, 50), 1, new int[]{255, 255, 255}, new int[]{0, 0, 0}},
        };
        List<Object> out = new ArrayList<>();
        for (Object[] c : cases) {
            int bits = (Integer) c[1];
            ImageProcessor ip = bits == 24 ? PfShade.rgbImage(120, 90, 9) : Gen.tex(bits, 120, 90, 200 + bits);
            ImagePlus imp = new ImagePlus("lab", ip);
            imp.show();
            IJ.run("Clear Results");
            int[] fg = (int[]) c[4], bg = (int[]) c[5];
            IJ.setForegroundColor(fg[0], fg[1], fg[2]); IJ.setBackgroundColor(bg[0], bg[1], bg[2]);
            Roi measureRoi = new Roi(2, 2, 6, 6);
            IJ.run("Set Measurements...", "area mean redirect=None decimal=3");
            for (int k = 0; k < (Integer) c[3]; k++) { imp.setRoi((Roi) measureRoi.clone()); IJ.run(imp, "Measure", ""); }
            Roi roi = (Roi) ((Roi) c[2]).clone();
            imp.setRoi(roi);
            ImageProcessor before = imp.getProcessor().duplicate();
            IJ.run(imp, "Label", "");
            Map<String, Object> rec = J.o("name", c[0], "bits", bits, "count", c[3], "fg", fg, "bg", bg, "roi", J.roi(roi), "input", imgJson(before), "output", imgJson(imp.getProcessor()));
            Map<String, Object> metrics = new LinkedHashMap<>();
            for (int size : new int[]{9, 12}) {
                java.awt.Font f = new java.awt.Font("SansSerif", java.awt.Font.PLAIN, size);
                java.awt.image.BufferedImage bi = new java.awt.image.BufferedImage(1, 1, java.awt.image.BufferedImage.TYPE_INT_RGB);
                java.awt.Graphics gg = bi.getGraphics(); gg.setFont(f);
                java.awt.FontMetrics fm = gg.getFontMetrics(f);
                metrics.put("" + size, J.o("width", fm.stringWidth("" + c[3]), "height", fm.getHeight(), "ascent", fm.getAscent()));
            }
            rec.put("metrics", metrics);
            out.add(rec);
            ImagePlus c2;
            while ((c2 = WindowManager.getCurrentImage()) != null) { c2.changes = false; c2.close(); }
        }
        new Fx("shade", "label", "label").call("IJ.run(imp, \"Measure\", \"\") count times, then IJ.run(imp, \"Label\", \"\"): Filler(\"label\").label in macro mode")
            .put("cases", out).write();
    }
}
