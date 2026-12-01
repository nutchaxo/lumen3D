import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;

/**
 * ImageJ 1.54p oracle of the run() option strings (package PC of DOCS/studio-advanced/macros/FINISH.md): ImageJ's legacy macro rewrites
 * (Macro.setOptions of GaussianBlur, MaximumFinder, ParticleAnalyzer, Rotator, StackLabeler, SubstackMaker, Thresholder, RGBStackMerge…),
 * the conditional fields of calibrated / thresholded images, the aliases and the PC-owned dialogs. Each case of
 * tests/fixtures/ij-macro/legacy-options/<group>/<case>.ijm prints a fingerprint of what the commands did; this driver records, per case,
 * the Log lines, the messages ImageJ writes outside the Log (IJ.error / IJ.showMessage print to stdout when no ImageJ window exists,
 * recorded as "<method>: <text>") and the macro error. A dialog that shows (the "Macro Error" box, a message box) is
 * closed at once by a watcher thread. Compared by tests/js/test_ij_macro_options_legacy.mjs.
 *
 * Usage: OptionsGolden <corpusDir> <out.json>   (tools/ij_fixtures/macro/run_options.sh). The JVM is NOT headless (a GenericDialog
 * is built, never shown, in macro mode). Every case starts with setBatchMode(true): no window shows. Each case runs in its own class
 * loader (fresh ImageJ statics). Local only (needs a desktop session): never shipped, never run in CI.
 */
@SuppressWarnings("unchecked")
public class OptionsGolden {
    static final int CASE_TIMEOUT_S = 60;
    static final Set<String> MESSAGE_KINDS = new HashSet<>(Arrays.asList("error", "showMessage", "errorDialog"));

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
        // a modal dialog would block the case (the "Macro Error" box of Interpreter.showError, a message box): closed as soon as it shows;
        // what the case checks is printed by the case, the macro error is read from the interpreter (MacroProbe)
        Thread closer = new Thread(() -> {
            while (true) {
                try {
                    Thread.sleep(150);
                    for (java.awt.Window w : java.awt.Window.getWindows())
                        if (w instanceof java.awt.Dialog && w.isShowing()) java.awt.EventQueue.invokeLater(w::dispose);
                } catch (Throwable t) { }
            }
        });
        closer.setDaemon(true);
        closer.start();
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
            for (String[] ev : events) {
                if (ev[0].equals("log")) lines.add(ev[1]);
                // the messages a window would show; the Results table ImageJ prints to stdout without a window (IJ.write) is left out
                else if (MESSAGE_KINDS.contains(ev[0])) lines.add(ev[0] + ": " + ev[1]);
            }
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
