package ij.plugin.frame;

import ij.*;
import ij.gui.*;
import ij.process.*;
import java.awt.*;
import java.util.List;
import java.awt.event.*;
import java.lang.reflect.*;
import java.util.*;

/**
 * Lane adjust of package PF: drives the REAL ij.plugin.frame.ColorThresholder (a window: needs a desktop session). The event handlers
 * are called the way the AWT calls them (itemStateChanged with the Choice / Checkbox that changed), the private fields are read by
 * reflection. In ij.plugin.frame only to reach the package-private members.
 */
public final class PfAdjustCT {
    static Object field(Object o, String name) throws Exception {
        for (Class<?> c = o.getClass(); c != null; c = c.getSuperclass()) {
            try { Field f = c.getDeclaredField(name); f.setAccessible(true); return f.get(o); } catch (NoSuchFieldException e) { /* up */ }
        }
        throw new NoSuchFieldException(name);
    }
    static void setField(Object o, String name, Object v) throws Exception {
        for (Class<?> c = o.getClass(); c != null; c = c.getSuperclass()) {
            try { Field f = c.getDeclaredField(name); f.setAccessible(true); f.set(o, v); return; } catch (NoSuchFieldException e) { /* up */ }
        }
        throw new NoSuchFieldException(name);
    }
    static Object call(Object o, String name, Class<?>[] types, Object... args) throws Exception {
        Method m = o.getClass().getDeclaredMethod(name, types);
        m.setAccessible(true);
        try { return m.invoke(o, args); } catch (InvocationTargetException e) { throw (Exception) e.getCause(); }
    }
    static void fire(Object ct, Choice ch, int index) throws Exception {
        ch.select(index);
        ((ItemListener) ct).itemStateChanged(new ItemEvent(ch, ItemEvent.ITEM_STATE_CHANGED, ch.getItem(index), ItemEvent.SELECTED));
    }
    static void fire(Object ct, Checkbox cb, boolean state) {
        cb.setState(state);
        ((ItemListener) ct).itemStateChanged(new ItemEvent(cb, ItemEvent.ITEM_STATE_CHANGED, cb.getLabel(), state ? ItemEvent.SELECTED : ItemEvent.DESELECTED));
    }
    static int[] ints(Object ct, String... names) throws Exception {
        int[] r = new int[names.length];
        for (int i = 0; i < r.length; i++) r[i] = ((Number) field(ct, names[i])).intValue();
        return r;
    }
    static byte[] plane(int[] px, int shift) { byte[] b = new byte[px.length]; for (int i = 0; i < b.length; i++) b[i] = (byte) (px[i] >> shift); return b; }

    static Map<String, Object> snapshot(Object ct, ImagePlus imp, String what, boolean withPixels) throws Exception {
        LinkedHashMap<String, Object> m = new LinkedHashMap<>();
        m.put("step", what);
        m.put("colorSpace", field(ct, "colorSpace"));
        m.put("ranges", ints(ct, "minHue", "maxHue", "minSat", "maxSat", "minBri", "maxBri"));
        m.put("pass", new boolean[] { ((Checkbox) field(ct, "bandPassH")).getState(), ((Checkbox) field(ct, "bandPassS")).getState(), ((Checkbox) field(ct, "bandPassB")).getState() });
        m.put("dark", ((Checkbox) field(ct, "darkBackground")).getState());
        m.put("labels", new String[] { ((Label) field(ct, "labelh")).getText(), ((Label) field(ct, "labels")).getText(), ((Label) field(ct, "labelb")).getText() });
        if (withPixels) {
            int[] px = (int[]) imp.getProcessor().getPixels();
            m.put("r", plane(px, 16)); m.put("g", plane(px, 8)); m.put("b", plane(px, 0));
            ImageProcessor mask = (ImageProcessor) imp.getProperty("Mask");
            if (mask != null) m.put("mask", (byte[]) mask.getPixels());
        }
        return m;
    }
    static int[] hist(Object ct, String plotName) throws Exception {
        Object p = field(ct, plotName);
        Method g = p.getClass().getDeclaredMethod("getHistogram");
        g.setAccessible(true);
        return (int[]) g.invoke(p);
    }

    static int itemIndex(Choice c, String name) { for (int i = 0; i < c.getItemCount(); i++) if (c.getItem(i).equals(name)) return i; throw new IllegalArgumentException(name); }
    static void settle() throws Exception { Thread.sleep(250); }
    static void filtered(Object ct, ImagePlus imp) throws Exception {
        settle();
        call(ct, "reset", new Class<?>[] { ImagePlus.class }, imp);
        call(ct, "apply", new Class<?>[] { ImagePlus.class }, imp);
    }

    /**
     * script: {"space", i} {"method", name} {"mode", i} {"dark", bool} {"pass", h, s, b} {"ranges", minH, maxH, minS, maxS, minB, maxB}
     *         {"roi", Roi} {"sample"} {"select"} {"apply"} {"macro"}; every step answers a snapshot (with the pixels after an apply).
     */
    public static List<Object> run(ImagePlus imp, boolean blackBackground, List<Object[]> script) throws Exception {
        Prefs.blackBackground = blackBackground;
        Prefs.set("cthresholder.dark", true);
        WindowManager.setTempCurrentImage(imp);
        Recorder rec = new Recorder();
        Recorder.record = true;
        // `method` and `mode` are static fields of the class: a window opened after another starts with the last choice
        Field fm = ColorThresholder.class.getDeclaredField("method"); fm.setAccessible(true); fm.set(null, "Default");
        Field fo = ColorThresholder.class.getDeclaredField("mode"); fo.setAccessible(true); fo.setInt(null, 0);
        ColorThresholder ct = new ColorThresholder();
        List<Object> out = new ArrayList<>();
        try {
            settle();
            Choice space = (Choice) field(ct, "colorSpaceChoice"), method = (Choice) field(ct, "methodChoice"), mode = (Choice) field(ct, "modeChoice");
            Checkbox dark = (Checkbox) field(ct, "darkBackground");
            out.add(snapshot(ct, imp, "open", false));
            List<Object> hists = new ArrayList<>();
            for (Object[] s : script) {
                String op = (String) s[0];
                if (op.equals("space")) fire(ct, space, ((Number) s[1]).intValue());
                else if (op.equals("method")) fire(ct, method, itemIndex(method, (String) s[1]));
                else if (op.equals("mode")) fire(ct, mode, ((Number) s[1]).intValue());
                else if (op.equals("dark")) fire(ct, dark, (Boolean) s[1]);
                else if (op.equals("pass")) {
                    ((Checkbox) field(ct, "bandPassH")).setState((Boolean) s[1]);
                    ((Checkbox) field(ct, "bandPassS")).setState((Boolean) s[2]);
                    ((Checkbox) field(ct, "bandPassB")).setState((Boolean) s[3]);
                } else if (op.equals("ranges")) {
                    String[] n = { "minHue", "maxHue", "minSat", "maxSat", "minBri", "maxBri" };
                    for (int i = 0; i < 6; i++) setField(ct, n[i], ((Number) s[1 + i]).intValue());
                    call(ct, "updateScrollBars", new Class<?>[0]);   // the sliders hold what the operator dragged them to
                } else if (op.equals("roi")) { imp.setRoi((Roi) s[1]); }
                else if (op.equals("sample")) { call(ct, "sample", new Class<?>[0]); call(ct, "apply", new Class<?>[] { ImagePlus.class }, imp); }
                else if (op.equals("select")) { call(ct, "createSelection", new Class<?>[0]); }
                else if (op.equals("apply")) { /* the snapshot below applies */ }
                else if (op.equals("macro")) {
                    Field ta = Recorder.class.getDeclaredField("textArea"); ta.setAccessible(true);
                    TextArea t = (TextArea) ta.get(null);
                    t.setText("");
                    call(ct, "generateMacro", new Class<?>[0]);
                    LinkedHashMap<String, Object> m = new LinkedHashMap<>(); m.put("step", "macro"); m.put("text", t.getText());
                    out.add(m);
                    continue;
                } else throw new IllegalArgumentException(op);
                settle();
                if (op.equals("select")) {
                    Roi r = imp.getRoi();
                    LinkedHashMap<String, Object> m = new LinkedHashMap<>(); m.put("step", "select");
                    if (r != null) {
                        Rectangle b = r.getBounds();
                        m.put("bounds", new int[] { b.x, b.y, b.width, b.height });
                        ImageProcessor mk = r.getMask();
                        if (mk != null) { byte[] src = (byte[]) mk.getPixels(); byte[] d = new byte[src.length]; for (int i = 0; i < d.length; i++) d[i] = (byte) (src[i] != 0 ? 1 : 0); m.put("mask", d); }
                        m.put("type", r.getType());
                    }
                    out.add(m);
                    continue;
                }
                boolean px = op.equals("apply") || op.equals("sample") || op.equals("mode");
                if (px) filtered(ct, imp);
                Map<String, Object> st = snapshot(ct, imp, op, px);
                out.add(st);
                hists.add(new Object[] { out.size() - 1, hist(ct, "plot"), hist(ct, "splot"), hist(ct, "bplot") });
            }
            LinkedHashMap<String, Object> h = new LinkedHashMap<>(); h.put("step", "histograms"); h.put("lists", hists);
            out.add(h);
        } finally {
            Recorder.record = false;
            ct.close();
            rec.close();
            imp.close();
            WindowManager.setTempCurrentImage(null);
        }
        return out;
    }
}
