package ij.plugin.frame;

import ij.*;
import ij.process.*;
import java.util.*;

/**
 * Lane adjust of package PF: drives the REAL ij.plugin.frame.ContrastAdjuster (a window: needs a desktop session) through its
 * package-private methods, the way doUpdate() does, and reports the state after every step. The class is in ij.plugin.frame
 * only to reach those members.
 */
public final class PfAdjustCA {
    static Map<String, Object> state(ContrastAdjuster ca, ImagePlus imp, String what) {
        LinkedHashMap<String, Object> m = new LinkedHashMap<>();
        m.put("step", what);
        m.put("min", ca.min); m.put("max", ca.max);
        m.put("displayMin", imp.getDisplayRangeMin()); m.put("displayMax", imp.getDisplayRangeMax());
        m.put("defaultMin", ca.defaultMin); m.put("defaultMax", ca.defaultMax);
        m.put("sliderRange", ca.sliderRange);
        m.put("brightness", ca.brightnessSlider.getValue());
        if (ca.contrastSlider != null) m.put("contrast", ca.contrastSlider.getValue());
        if (ca.minSlider != null) { m.put("minSlider", ca.minSlider.getValue()); m.put("maxSlider", ca.maxSlider.getValue()); }
        if (ca.windowLevel) { m.put("levelLabel", ca.levelLabel.getText().trim()); m.put("windowLabel", ca.windowLabel.getText().trim()); }
        else { m.put("minLabel", ca.minLabel.getText().trim()); m.put("maxLabel", ca.maxLabel.getText().trim()); }
        m.put("autoThreshold", ca.autoThreshold);
        return m;
    }

    /** steps: {"setup"} | {"brightness", v} | {"contrast", v} | {"min", v} | {"max", v} | {"auto"} | {"reset"}. */
    public static List<Object> run(String arg, ImagePlus imp, List<Object[]> steps) {
        WindowManager.setTempCurrentImage(imp);
        ContrastAdjuster ca = new ContrastAdjuster();
        ca.run(arg);
        List<Object> out = new ArrayList<>();
        try {
            ImageProcessor ip = imp.getProcessor();
            ca.previousImageID = 0;
            ca.setup(imp);
            ca.updatePlot(); ca.updateLabels(imp);
            out.add(state(ca, imp, "setup"));
            for (Object[] s : steps) {
                String op = (String) s[0];
                if (s.length > 1 && s[1] instanceof String) {
                    int sr = ca.sliderRange, mid = sr / 2;
                    String t = (String) s[1];
                    s = new Object[] { op, t.equals("mid") ? mid : t.equals("midp1") ? mid + 1 : t.equals("midm5") ? mid - 5 : t.equals("top-1") ? sr - 1 : sr };
                }
                // the operator's drag first moves the slider that fired the event (updateScrollBars leaves it where it is)
                if (op.equals("brightness")) ca.brightnessSlider.setValue(((Number) s[1]).intValue());
                else if (op.equals("contrast")) ca.contrastSlider.setValue(((Number) s[1]).intValue());
                else if (op.equals("min") && ca.minSlider != null) ca.minSlider.setValue(((Number) s[1]).intValue());
                else if (op.equals("max") && ca.maxSlider != null) ca.maxSlider.setValue(((Number) s[1]).intValue());
                if (op.equals("brightness")) ca.adjustBrightness(imp, ip, ((Number) s[1]).doubleValue());
                else if (op.equals("contrast")) ca.adjustContrast(imp, ip, ((Number) s[1]).intValue());
                else if (op.equals("min")) ca.adjustMin(imp, ip, ((Number) s[1]).doubleValue());
                else if (op.equals("max")) ca.adjustMax(imp, ip, ((Number) s[1]).doubleValue());
                else if (op.equals("auto")) ca.autoAdjust(imp, ip);
                else if (op.equals("reset")) ca.reset(imp, ip);
                else throw new IllegalArgumentException(op);
                ca.updatePlot(); ca.updateLabels(imp);
                String name = op + (s.length > 1 ? "=" + s[1] : "");
                out.add(state(ca, imp, name));
            }
        } finally {
            ca.close();
            imp.close();
            WindowManager.setTempCurrentImage(null);
        }
        return out;
    }
}
