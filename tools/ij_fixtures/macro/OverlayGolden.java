import ij.IJ;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;

/**
 * ImageJ 1.54p oracle of the graphics namespaces of the macro language (package PB of the finish phase, FINISH.md §1): Overlay.*,
 * Plot.*, Fit.*, the text built-ins (setFont, getStringWidth, drawString, makeText), Image › Overlay commands and IJ.d2s.
 *
 *   OverlayGolden corpus <corpusDir> <out.json>   every <corpusDir>/<group>/<case>.ijm through the real interpreter (MacroProbe.runFlat,
 *                                                 one class loader per case so no static leaks), record { log, error } per case
 *   OverlayGolden d2s <out.json>                  IJ.d2s(n, places) for a fixed set of doubles, places 0..9 and -1..-9 (scientific)
 *
 * The JVM is NOT headless (an overlay of a batch-mode image, the Plot window of Plot.show and the ROI Manager are AWT objects that a
 * headless JVM refuses); every corpus case starts with setBatchMode(true), so no window is ever shown. Local only (desktop session),
 * never CI, never shipped. Run through tools/ij_fixtures/macro/run_gfx.sh.
 */
@SuppressWarnings("unchecked")
public class OverlayGolden {
    static final int CASE_TIMEOUT_S = 60;

    public static void main(String[] args) throws Exception {
        Locale.setDefault(Locale.ROOT);
        if (args.length >= 2 && args[0].equals("d2s")) { d2s(Paths.get(args[1]).toAbsolutePath().normalize()); return; }
        if (args.length < 3 || !args[0].equals("corpus")) { System.err.println("usage: OverlayGolden corpus <dir> <out.json> | d2s <out.json>"); System.exit(2); }
        System.setProperty("java.awt.headless", "false");
        Path corpus = Paths.get(args[1]).toAbsolutePath().normalize();
        Path out = Paths.get(args[2]).toAbsolutePath().normalize();
        TreeMap<String, Path> cases = new TreeMap<>();
        try (DirectoryStream<Path> groups = Files.newDirectoryStream(corpus)) {
            for (Path g : groups) {
                if (!Files.isDirectory(g)) continue;
                try (DirectoryStream<Path> fs = Files.newDirectoryStream(g, "*.ijm")) {
                    for (Path f : fs) {
                        String n = f.getFileName().toString();
                        cases.put(g.getFileName() + "/" + n.substring(0, n.length() - 4), f);
                    }
                }
            }
        }
        String only = System.getProperty("ijm.only", "");
        ExecutorService ex = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r); t.setDaemon(true); return t; });
        StringBuilder sb = new StringBuilder("{\n");
        boolean first = true;
        int suspicious = 0;
        for (Map.Entry<String, Path> e : cases.entrySet()) {
            if (!only.isEmpty() && !e.getKey().contains(only)) continue;
            String code = new String(Files.readAllBytes(e.getValue()), StandardCharsets.UTF_8);
            Future<Object[]> fu = ex.submit(() -> runIsolated(code));
            Object[] o;
            try { o = fu.get(CASE_TIMEOUT_S, TimeUnit.SECONDS); }
            catch (TimeoutException t) { System.err.println("TIMEOUT " + e.getKey()); System.exit(2); return; }
            List<String[]> events = (List<String[]>) o[0];
            String error = (String) o[1];
            int line = (Integer) o[2];
            String thrown = (String) o[4];
            if (error != null) error = error.replace("\r\n", "\n");
            if (thrown != null && error == null && !thrown.contains("Macro canceled")) {
                System.err.println("UNEXPECTED JAVA EXCEPTION " + e.getKey() + ": " + thrown);
                suspicious++;
            }
            List<String> lines = new ArrayList<>();
            for (String[] ev : events) if (ev[0].equals("log")) lines.add(ev[1]);
            if (!first) sb.append(",\n");
            first = false;
            sb.append("  ").append(q(e.getKey())).append(": {\"log\": [");
            for (int i = 0; i < lines.size(); i++) { if (i > 0) sb.append(", "); sb.append(q(lines.get(i))); }
            sb.append("], \"error\": ");
            if (error == null) sb.append("null");
            else sb.append("{\"message\": ").append(q(error)).append(", \"line\": ").append(line).append("}");
            sb.append("}");
        }
        sb.append("\n}\n");
        Files.createDirectories(out.getParent());
        Files.write(out, sb.toString().getBytes(StandardCharsets.UTF_8));
        System.out.println("cases: " + cases.size() + ", unexpected java exceptions: " + suspicious + " -> " + out);
        System.exit(suspicious == 0 ? 0 : 3);
    }

    /** The doubles of the d2s vector: exact binary ties at 0..9 places, decimal near-ties, every magnitude, and the special values. */
    static List<Double> d2sValues() {
        LinkedHashSet<Double> v = new LinkedHashSet<>();
        for (int k = -40; k <= 40; k++) { v.add(k / 2.0); v.add(k / 4.0); v.add(k / 8.0); v.add(k / 16.0); v.add(k / 1024.0); }
        int[] ms = { 0, 1, 2, 3, 7, 12, 26, 99, 123, 4567, 98765 };
        for (int p = 0; p <= 9; p++) for (int m : ms) {
            double t = (m + 0.5) / Math.pow(10, p);
            v.add(t); v.add(-t); v.add(Math.nextUp(t)); v.add(Math.nextDown(t));
        }
        double[] named = { 2.675, 1.005, 1.015, 1.025, 0.125, 0.375, 0.0005, 0.00005, 0.000005, 1.0000005, 0.1, 0.2, 0.3, 1.0 / 3, 2.0 / 3, 0.7, 1.45, 2.5, 3.5,
            -0.5, -1.5, -2.5, -0.0001, -0.004, -0.005, -0.006, 123456789012.123456789, 1e21, 1e22, 1.2345678901234567e25, Math.pow(2, 60), Math.pow(2, 70), 1e15 + 0.5,
            9.995, 9.9995, 99.5, 0.9995, 4.35, 8.345, 1e-10, 3e-7, 5e-5, 1.5e-5, 2.5e-9, Double.MAX_VALUE, Double.MIN_VALUE, Float.MAX_VALUE, -Float.MAX_VALUE,
            Float.MIN_VALUE, 65535, 255, 1e6, 1e7 + 0.05, 1234.5678, -1234.5678, 0.0, -0.0, Math.PI, Math.E, Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY };
        for (double d : named) v.add(d);
        Random r = new Random(42);
        for (int e = -14; e <= 23; e++) for (int i = 0; i < 24; i++) {
            double d = r.nextDouble() * Math.pow(10, e);
            if (i % 3 == 1) d = -d;
            if (i % 5 == 2) d = Math.rint(d * 1000) / 1000;   // decimal-looking values
            v.add(d);
        }
        return new ArrayList<>(v);
    }

    static void d2s(Path out) throws IOException {
        StringBuilder sb = new StringBuilder("{\n  \"reference\": \"ij.IJ.d2s(n, places) of ij-1.54p.jar; places 0..9 then -1..-9; bits = Double.doubleToRawLongBits as 16 hex\",\n  \"cases\": [\n");
        List<Double> vals = d2sValues();
        for (int i = 0; i < vals.size(); i++) {
            double d = vals.get(i);
            sb.append("    [\"").append(String.format("%016x", Double.doubleToRawLongBits(d))).append("\", [");
            int k = 0;
            for (int p = 0; p <= 9; p++) { if (k++ > 0) sb.append(","); sb.append(q(IJ.d2s(d, p))); }
            for (int p = -1; p >= -9; p--) { sb.append(","); sb.append(q(IJ.d2s(d, p))); }
            sb.append("]]").append(i < vals.size() - 1 ? ",\n" : "\n");
        }
        sb.append("  ]\n}\n");
        Files.createDirectories(out.getParent());
        Files.write(out, sb.toString().getBytes(StandardCharsets.UTF_8));
        System.out.println("d2s values: " + vals.size() + " -> " + out);
    }

    static java.net.URLClassLoader isolatedLoader() throws Exception {
        List<java.net.URL> urls = new ArrayList<>();
        String stub = System.getProperty("macro.stubdir");
        if (stub != null) urls.add(new File(stub).toURI().toURL());
        for (String p : System.getProperty("java.class.path").split(File.pathSeparator)) urls.add(new File(p).toURI().toURL());
        return new java.net.URLClassLoader(urls.toArray(new java.net.URL[0]), ClassLoader.getPlatformClassLoader());
    }

    static Object[] runIsolated(String code) throws Exception {
        try (java.net.URLClassLoader cl = isolatedLoader()) {
            return (Object[]) cl.loadClass("ij.macro.MacroProbe").getMethod("runFlat", String.class).invoke(null, code);
        }
    }

    static String q(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 0x20 || c > 0x7e) b.append(String.format("\\u%04x", (int) c));
                    else b.append(c);
            }
        }
        return b.append('"').toString();
    }
}
