import ij.*;
import ij.gui.*;
import ij.measure.*;
import ij.process.*;
import java.util.*;

/** Image > Stacks > Tools > Plot XY Profile: a stack of profile plots with one vertical scale. */
final class PfXyCases {
    static ImageStack stack(int bits, int w, int h, int n, long seed) {
        ImageStack st = new ImageStack(w, h);
        Random rnd = new Random(seed);
        for (int k = 0; k < n; k++) {
            ImageProcessor ip = bits == 8 ? new ByteProcessor(w, h) : bits == 16 ? new ShortProcessor(w, h) : new FloatProcessor(w, h);
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
                double v = 40 + 30 * Math.sin((x + 5 * k) / 7.0) + 12 * Math.cos(y / 5.0) + 25 * k + rnd.nextInt(6);
                if (bits == 8) ip.set(x, y, (int) Math.max(0, Math.min(255, v)));
                else if (bits == 16) ip.set(x, y, (int) (v * 40));
                else ip.setf(x, y, (float) (v * 0.5 - 30));
            }
            st.addSlice("s" + (k + 1), ip);
        }
        return st;
    }

    interface Setup { void apply(ImagePlus imp); }

    static void xyCase(String name, int bits, Setup setup) {
        PfGelMain.kase("xy", name, "plotXY", f -> {
            ImageStack st = stack(bits, 64, 40, 4, 5 + bits);
            ImagePlus imp = new ImagePlus("stack.tif", st);
            setup.apply(imp);
            List<Object> ins = new ArrayList<>();
            for (int i = 1; i <= st.getSize(); i++) ins.add(J.image(st.getProcessor(i)));
            f.put("inputs", ins);
            f.put("roi", J.roi(imp.getRoi()));
            f.put("roiType", imp.getRoi().getType());
            f.put("dims", new int[]{imp.getNChannels(), imp.getNSlices(), imp.getNFrames()});
            f.put("position", new int[]{imp.getChannel(), imp.getSlice(), imp.getFrame()});
            // the profiles ProfilePlot computes on every plane (the plot is drawn from them)
            List<Object> profiles = new ArrayList<>();
            double ymin = 0, ymax = 0;
            int[] pos = {imp.getChannel(), imp.getSlice(), imp.getFrame()};
            int dim = imp.getNDimensions();
            int length = dim == 3 ? imp.getImageStackSize() : (imp.getNFrames() == 1 ? imp.getNSlices() : imp.getNFrames());
            boolean plotFrames = !(dim > 3 && imp.getNFrames() == 1);
            for (int i = 0; i < length; i++) {
                if (dim == 3) imp.setPosition(i + 1);
                else if (plotFrames) imp.setPosition(pos[0], pos[1], i + 1); else imp.setPosition(pos[0], i + 1, pos[2]);
                ProfilePlot pp = new ProfilePlot(imp);
                profiles.add(pp.getProfile());
                if (pp.getMin() < ymin) ymin = pp.getMin();
                if (pp.getMax() > ymax) ymax = pp.getMax();
            }
            imp.setPosition(pos[0], pos[1], pos[2]);
            f.put("profiles", profiles);
            f.put("yMin", ymin);
            f.put("yMax", ymax);
            IJ.run(imp, "Plot XY Profile", "");
            ImagePlus out = WindowManager.getCurrentImage();
            f.put("out", J.o("title", out.getTitle(), "width", out.getWidth(), "height", out.getHeight(), "nSlices", out.getStackSize(), "slice", out.getCurrentSlice(), "bitDepth", out.getBitDepth()));
            f.put("fixedMin", ProfilePlot.getFixedMin());
            f.put("fixedMax", ProfilePlot.getFixedMax());
            out.changes = false; imp.changes = false;
        });
    }

    static void run() {
        xyCase("line_8bit", 8, imp -> imp.setRoi(new Line(4, 6, 58, 30)));
        xyCase("line_16bit", 16, imp -> { imp.setRoi(new Line(4, 6, 58, 30)); imp.setSlice(2); });
        xyCase("rect_32bit", 32, imp -> imp.setRoi(new Roi(8, 5, 40, 20)));
        xyCase("polyline_8bit", 8, imp -> imp.setRoi(new PolygonRoi(new float[]{4, 20, 40, 60}, new float[]{30, 8, 25, 10}, Roi.POLYLINE)));
        xyCase("line_calibrated", 8, imp -> { Calibration c = imp.getCalibration(); c.pixelWidth = 0.5; c.pixelHeight = 0.5; c.setUnit("um"); imp.setRoi(new Line(4, 6, 58, 30)); });
        xyCase("hyper_frames", 8, imp -> { imp.setDimensions(1, 2, 2); imp.setOpenAsHyperStack(true); imp.setRoi(new Line(4, 6, 58, 30)); imp.setPosition(1, 2, 1); });
        xyCase("hyper_slices", 8, imp -> { imp.setDimensions(1, 4, 1); imp.setOpenAsHyperStack(true); imp.setRoi(new Line(4, 6, 58, 30)); });
    }
}
