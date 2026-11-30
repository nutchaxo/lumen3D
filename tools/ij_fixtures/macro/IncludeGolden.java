import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/**
 * ImageJ 1.54p oracle of the "#include" line of a macro file (ij.plugin.frame.Editor.doInclude, called by Editor.runMacro and
 * Macro_Runner.runMacroFile): the text the interpreter then runs, the IJ.error a missing file shows and the Log / error of that run.
 * The included files are written to a scratch folder; every occurrence of that folder in the record is written "/R/" (the virtual root
 * tests/js/test_ij_macro_include.mjs reads them from). Package PC of DOCS/studio-advanced/macros/FINISH.md.
 *
 * Usage: IncludeGolden <out.json> <scratchDir>   (tools/ij_fixtures/macro/run_include.sh, headless, Local only, never CI)
 */
public class IncludeGolden {
    static final String LIB = "function twice(x) { return 2*x; }\nprint(\"lib loaded\");\n";
    static final String LIB_CRLF = "function thrice(x) { return 3*x; }\r\nprint(\"crlf lib\");\r\n";

    public static void main(String[] a) throws Exception {
        Locale.setDefault(Locale.ROOT);
        Path out = Paths.get(a[0]).toAbsolutePath();
        Path dir = Paths.get(a[1]).toAbsolutePath();
        Files.createDirectories(dir);
        Files.write(dir.resolve("lib.ijm"), LIB.getBytes(StandardCharsets.UTF_8));
        Files.write(dir.resolve("crlf.ijm"), LIB_CRLF.getBytes(StandardCharsets.UTF_8));
        String R = dir.toString().replace('\\', '/') + "/";
        LinkedHashMap<String, String> cases = new LinkedHashMap<>();
        cases.put("found", "#include " + R + "lib.ijm\nprint(twice(3));\n");
        cases.put("comment-form", "// include " + R + "lib.ijm\nprint(twice(4));\n");
        cases.put("no-final-newline", "#include " + R + "lib.ijm\nprint(twice(5));");
        cases.put("missing", "#include " + R + "nope.ijm\nprint(1);\n");
        cases.put("quoted-path", "#include \"" + R + "lib.ijm\"\nprint(2);\n");
        cases.put("crlf-source", "#include " + R + "crlf.ijm\r\nprint(thrice(2));\r\n");
        cases.put("line-numbers", "#include " + R + "lib.ijm\nprint(1);\nx = y + 1;\n");
        cases.put("not-first-line", "print(0);\n#include " + R + "lib.ijm\n");
        cases.put("leading-space", " #include " + R + "lib.ijm\nprint(3);\n");
        StringBuilder sb = new StringBuilder("{\n");
        boolean first = true;
        for (Map.Entry<String, String> e : cases.entrySet()) {
            String code = e.getValue();
            PrintStream old = System.out;
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            String included;
            try {
                System.setOut(new PrintStream(buf, true, "UTF-8"));
                included = ij.plugin.frame.Editor.doInclude(code);
            } finally { System.setOut(old); }
            String shown = new String(buf.toByteArray(), StandardCharsets.UTF_8).replace("\r\n", "\n");
            ij.macro.MacroProbe.Result r = ij.macro.MacroProbe.run(included);
            List<String> log = new ArrayList<>();
            for (String[] ev : r.events) log.add(ev[0].equals("log") ? ev[1] : ev[0] + ": " + ev[1]);
            if (!first) sb.append(",\n");
            first = false;
            sb.append("  ").append(q(e.getKey())).append(": {\"source\": ").append(q(code.replace(R, "/R/")))
              .append(", \"included\": ").append(q(included.replace(R, "/R/")))
              .append(", \"shown\": ").append(q(shown.replace(R, "/R/")))
              .append(", \"log\": [");
            for (int i = 0; i < log.size(); i++) { if (i > 0) sb.append(", "); sb.append(q(log.get(i).replace(R, "/R/"))); }
            sb.append("], \"error\": ");
            if (r.error == null) sb.append("null");
            else sb.append("{\"message\": ").append(q(r.error.replace(R, "/R/"))).append(", \"line\": ").append(r.line).append("}");
            sb.append("}");
        }
        sb.append("\n}\n");
        Files.write(out, sb.toString().getBytes(StandardCharsets.UTF_8));
        System.out.println("include cases: " + cases.size() + " -> " + out);
        System.exit(0);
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
                default: if (c < 0x20) b.append(String.format("\\u%04x", (int) c)); else b.append(c);
            }
        }
        return b.append('"').toString();
    }
}
