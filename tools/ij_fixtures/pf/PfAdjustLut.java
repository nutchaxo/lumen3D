package ij.plugin;

import ij.*;
import ij.process.*;
import java.awt.Color;
import java.awt.image.IndexColorModel;
import java.lang.reflect.*;
import java.util.*;

/**
 * Lane adjust of package PF: drives the REAL ColorPanel of ij.plugin.LUT_Editor (package-private, hence this package) the way its mouse
 * handlers and buttons do, and reports the look-up table of the image after every step.
 */
public final class PfAdjustLut {
    static Object get(Object o, String name) throws Exception { Field f = o.getClass().getDeclaredField(name); f.setAccessible(true); return f.get(o); }
    static void set(Object o, String name, Object v) throws Exception { Field f = o.getClass().getDeclaredField(name); f.setAccessible(true); f.set(o, v); }
    static Object call(Object o, String name, Class<?>[] t, Object... a) throws Exception {
        Method m = o.getClass().getDeclaredMethod(name, t); m.setAccessible(true);
        try { return m.invoke(o, a); } catch (InvocationTargetException e) { throw (Exception) e.getCause(); }
    }
    static Map<String, Object> table(ImagePlus imp, int mapSize, String what) {
        IndexColorModel cm = (IndexColorModel) imp.getChannelProcessor().getColorModel();
        byte[] r = new byte[256], g = new byte[256], b = new byte[256];
        cm.getReds(r); cm.getGreens(g); cm.getBlues(b);
        byte[] t = new byte[768];
        for (int i = 0; i < 256; i++) { t[i * 3] = r[i]; t[i * 3 + 1] = g[i]; t[i * 3 + 2] = b[i]; }
        LinkedHashMap<String, Object> m = new LinkedHashMap<>();
        m.put("step", what); m.put("mapSize", mapSize); m.put("table", t);
        return m;
    }

    /**
     * script: {"ramp", i, j, rgb_i, rgb_j}  a drag from entry i to entry j with the two colours chosen (i == j: a click, one colour)
     *         {"invert"}   {"resize", newSize, method}   {"cancel"}
     */
    public static List<Object> run(ImagePlus imp, List<Object[]> script) throws Exception {
        Class<?> cp = Class.forName("ij.plugin.ColorPanel");
        Constructor<?> k = cp.getDeclaredConstructor(ImagePlus.class);
        k.setAccessible(true);
        Object panel = k.newInstance(imp);
        List<Object> out = new ArrayList<>();
        out.add(table(imp, ((Number) call(panel, "getMapSize", new Class<?>[0])).intValue(), "open"));
        for (Object[] s : script) {
            String op = (String) s[0];
            if (op.equals("ramp")) {
                int i = ((Number) s[1]).intValue(), j = ((Number) s[2]).intValue();
                Color[] c = (Color[]) get(panel, "c");
                int mapSize = ((Number) get(panel, "mapSize")).intValue();
                // ColorPanel.mouseReleased, after the colour choosers
                int initial = i, fin = j;
                if (initial >= mapSize && fin >= mapSize) { out.add(table(imp, mapSize, "ramp-outside")); continue; }
                if (initial >= mapSize) initial = mapSize - 1;
                if (fin >= mapSize) fin = mapSize - 1;
                if (fin < 0) fin = 0;
                c[initial] = new Color(((Number) s[3]).intValue());
                c[fin] = new Color(((Number) s[initial == fin ? 3 : 4]).intValue());
                set(panel, "initialC", initial); set(panel, "finalC", fin);
                call(panel, "colorRamp", new Class<?>[0]);
                set(panel, "initialC", -1); set(panel, "finalC", -1);
                call(panel, "applyLUT", new Class<?>[0]);
                out.add(table(imp, mapSize, "ramp " + i + "-" + j));
            } else if (op.equals("invert")) {
                call(panel, "invert", new Class<?>[0]);
                out.add(table(imp, ((Number) get(panel, "mapSize")).intValue(), "invert"));
            } else if (op.equals("resize")) {
                int n = ((Number) s[1]).intValue();
                Field sm = cp.getDeclaredField("scaleMethod"); sm.setAccessible(true);
                sm.set(null, (String) s[2]);
                // ColorPanel.resize after its dialog
                byte[] reds = (byte[]) get(panel, "reds"), greens = (byte[]) get(panel, "greens"), blues = (byte[]) get(panel, "blues");
                call(panel, "scale", new Class<?>[] { byte[].class, byte[].class, byte[].class, int.class }, reds, greens, blues, n);
                set(panel, "mapSize", n);
                Color[] c = (Color[]) get(panel, "c");
                for (int i = 0; i < n; i++) c[i] = new Color(reds[i] & 255, greens[i] & 255, blues[i] & 255);
                call(panel, "applyLUT", new Class<?>[0]);
                out.add(table(imp, n, "resize " + n + " " + s[2]));
            } else if (op.equals("cancel")) {
                call(panel, "cancelLUT", new Class<?>[0]);
                out.add(table(imp, ((Number) get(panel, "mapSize")).intValue(), "cancel"));
            } else throw new IllegalArgumentException(op);
        }
        return out;
    }
}
