import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;

/**
 * ImageJ 1.54p oracle of the macro built-ins that need an image model, the ROI Manager or AWT colours
 * (tests/fixtures/ij-macro/builtins/ and tests/fixtures/ij-macro/roi/, compared by test_ij_macro_builtins2.mjs and
 * test_ij_macro_roi_shapes.mjs / test_ij_macro_roimanager_cmds.mjs).
 * Usage: BuiltinGolden <corpusDir> <out.json>
 * Same record as MacroGolden ({ "<group>/<case>": { "log": [...], "error": null | {"message","line"} } }) but the JVM is NOT
 * headless: the ROI Manager of a batch-mode macro is a hidden java.awt.Frame (RoiManager(true)), which a headless JVM refuses.
 * Every case starts with setBatchMode(true), so no window is ever shown. Each case runs in its own class loader (fresh statics).
 * Local only (needs a desktop session): never shipped, never run in CI.
 */
@SuppressWarnings("unchecked")
public class BuiltinGolden {
    static final int CASE_TIMEOUT_S = 60;

    public static void main(String[] args) throws Exception {
        Locale.setDefault(Locale.ROOT);
        System.setProperty("java.awt.headless", "false");
        Path corpus = Paths.get(args[0]).toAbsolutePath().normalize();
        Path out = Paths.get(args[1]).toAbsolutePath().normalize();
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
                    if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
                    else b.append(c);
            }
        }
        return b.append('"').toString();
    }
}
