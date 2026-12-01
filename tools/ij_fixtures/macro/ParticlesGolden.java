import ij.*;
import ij.measure.ResultsTable;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/**
 * Goldens of the page half of the macro finish (DOCS/studio-advanced/macros/FINISH.md, package PE) from the real ij-1.54p.jar:
 *   - Analyze Particles on thresholded 16-bit and 32-bit images: the default 8-connected tracing, "four" (4-connected, holes included),
 *     "in_situ" (the Show: output replaces the image: its type, title and pixels);
 *   - getImageInfo() (ImageInfo.getImageInfo) of 8 / 16 / 32-bit, RGB, stack and hyperstack images with calibration, threshold, selection,
 *     properties and Info;
 *   - Duplicate... "use" (the slice label as the title) and its legacy rule.
 * GUI-less but not headless (IJ.run builds ImageJ's menus). Every case is a macro run in batch mode whose return value is the case's output text. Writes tests/fixtures/ij-macro/particles-golden.json.
 *
 * Usage: ParticlesGolden <outDir (tests/fixtures/ij-macro)>     Local only, never CI (tools/ij_fixtures/macro/run_page.sh).
 */
public class ParticlesGolden {
    static final String PRELUDE = String.join("\n",
        "setBatchMode(true);",
        "run(\"Set Measurements...\", \"area mean min centroid perimeter shape redirect=None decimal=3\");",
        "run(\"Clear Results\");",
        "function blobs(title, type, scale) {",
        "  newImage(title, type + \" black\", 40, 30, 1);",
        "  setColor(100*scale); fillRect(0, 0, 40, 30);",
        "  setColor(3000*scale); fillRect(3, 3, 6, 5);",
        "  setColor(2500*scale); fillOval(15, 8, 10, 8);",
        "  setColor(4000*scale); fillRect(30, 20, 1, 1); fillRect(31, 21, 1, 1); fillRect(33, 20, 2, 1); fillRect(32, 21, 1, 2);",
        "  setColor(3500*scale); fillRect(25, 2, 8, 8); setColor(100*scale); fillRect(27, 4, 4, 4);",
        "  setColor(3200*scale); fillRect(28, 5, 2, 2);",
        "}",
        "function rows() {",
        "  s = \"n=\" + nResults + \"\\n\";",
        "  for (i = 0; i < nResults; i++) s = s + d2s(getResult(\"Area\", i), 9) + \" \" + d2s(getResult(\"Mean\", i), 9) + \" \" + d2s(getResult(\"Min\", i), 9) + \" \"",
        "    + d2s(getResult(\"Max\", i), 9) + \" \" + d2s(getResult(\"X\", i), 9) + \" \" + d2s(getResult(\"Y\", i), 9) + \" \" + d2s(getResult(\"Perim.\", i), 9)",
        "    + \" \" + d2s(getResult(\"Circ.\", i), 9) + \"\\n\";",
        "  return s;",
        "}",
        "function pixels() {",
        "  s = \"\"; for (y = 0; y < getHeight(); y++) { for (x = 0; x < getWidth(); x++) s = s + getPixel(x, y) + \",\"; s = s + \"\\n\"; }",
        "  return s;",
        "}",
        "");

    static final String[][] CASES = {
        { "particles-16-default", "blobs(\"p16\", \"16-bit\", 1); setThreshold(1000, 65535); run(\"Analyze Particles...\", \"display clear\"); return rows();" },
        { "particles-16-four", "blobs(\"p16\", \"16-bit\", 1); setThreshold(1000, 65535); run(\"Analyze Particles...\", \"display clear four\"); return rows();" },
        { "particles-16-holes", "blobs(\"p16\", \"16-bit\", 1); setThreshold(1000, 65535); run(\"Analyze Particles...\", \"display clear include\"); return rows();" },
        { "particles-16-size", "blobs(\"p16\", \"16-bit\", 1); setThreshold(1000, 65535); run(\"Analyze Particles...\", \"size=10-Infinity display clear\"); return rows();" },
        { "particles-16-range", "blobs(\"p16\", \"16-bit\", 1); setThreshold(2000, 3100); run(\"Analyze Particles...\", \"display clear\"); return rows();" },
        { "particles-32-default", "blobs(\"p32\", \"32-bit\", 0.001); setThreshold(0.95, 1e30); run(\"Analyze Particles...\", \"display clear\"); return rows();" },
        { "particles-32-four", "blobs(\"p32\", \"32-bit\", 0.001); setThreshold(0.95, 1e30); run(\"Analyze Particles...\", \"display clear four\"); return rows();" },
        { "particles-16-insitu-masks", "blobs(\"p16\", \"16-bit\", 1); setThreshold(1000, 65535); run(\"Analyze Particles...\", \"show=Masks display clear in_situ\");"
            + " return getTitle() + \" \" + bitDepth() + \" \" + nImages + \" \" + is(\"Inverting LUT\") + \"\\n\" + rows() + pixels();" },
        { "particles-16-insitu-outlines-bare", "blobs(\"p16\", \"16-bit\", 1); setThreshold(1000, 65535); run(\"Analyze Particles...\", \"show=[Bare Outlines] clear in_situ\");"
            + " return getTitle() + \" \" + bitDepth() + \" \" + nImages + \"\\n\" + pixels();" },
        { "particles-8-insitu-masks-black", "setOption(\"BlackBackground\", true); blobs(\"p8\", \"8-bit\", 0.05); setThreshold(100, 255); run(\"Analyze Particles...\", \"show=Masks clear in_situ\");"
            + " r = getTitle() + \" \" + bitDepth() + \" \" + nImages + \" \" + is(\"Inverting LUT\") + \"\\n\" + pixels(); setOption(\"BlackBackground\", false); return r;" },
        { "info-8bit", "newImage(\"i8\", \"8-bit ramp\", 64, 48, 1); return getImageInfo();" },
        { "info-16-cal", "newImage(\"i16\", \"16-bit ramp\", 40, 30, 1); run(\"Properties...\", \"channels=1 slices=1 frames=1 pixel_width=0.5 pixel_height=0.5 voxel_depth=1 unit=um\");"
            + " setMinAndMax(100, 30000); setThreshold(10000, 50000); makeRectangle(2, 3, 10, 8); Property.set(\"k1\", \"v1\"); setMetadata(\"Info\", \"line1\\nline2\"); return getImageInfo();" },
        { "info-32-line", "newImage(\"i32\", \"32-bit ramp\", 30, 20, 1); makeLine(1, 2, 25, 17); return getImageInfo();" },
        { "info-rgb", "newImage(\"rgb\", \"RGB white\", 20, 10, 1); makeOval(2, 2, 8, 5); return getImageInfo();" },
        { "info-stack", "newImage(\"st\", \"8-bit black\", 20, 10, 3); setSlice(2); setMetadata(\"Label\", \"lab2\"); return getImageInfo();" },
        { "info-hyper", "newImage(\"hs\", \"8-bit composite-mode\", 20, 10, 2, 3, 1); Stack.setPosition(2, 2, 1); return getImageInfo();" },
        { "info-points", "newImage(\"pt\", \"8-bit black\", 20, 10, 1); makeSelection(\"point\", newArray(2, 5, 9), newArray(3, 4, 7)); return getImageInfo();" },
        { "duplicate-use", "newImage(\"st\", \"8-bit black\", 20, 10, 3); setSlice(2); setMetadata(\"Label\", \"lab2\"); run(\"Duplicate...\", \"use\"); return getTitle();" },
        { "duplicate-legacy", "newImage(\"st\", \"8-bit black\", 20, 10, 3); setSlice(2); setMetadata(\"Label\", \"lab2\"); run(\"Duplicate...\", \" \"); return getTitle();" },
        { "duplicate-use-duplicate", "newImage(\"st\", \"8-bit black\", 20, 10, 3); setSlice(2); setMetadata(\"Label\", \"lab2\"); run(\"Duplicate...\", \"use duplicate\"); return getTitle() + \" \" + nSlices;" },
    };

    public static void main(String[] args) throws Exception {
        Path out = Paths.get(args[0]);
        StringBuilder sb = new StringBuilder();
        sb.append("{\n  \"imagej\": \"").append(IJ.getVersion()).append("\",\n  \"generator\": \"tools/ij_fixtures/macro/ParticlesGolden.java\",\n");
        sb.append("  \"prelude\": ").append(q(PRELUDE)).append(",\n  \"cases\": [\n");
        List<String> items = new ArrayList<>();
        for (int i = 0; i < CASES.length; i++) {
            String id = CASES[i][0], body = CASES[i][1];
            String only = System.getProperty("ijm.only", "");
            if (!only.isEmpty() && !id.contains(only)) continue;
            WindowManager.closeAllWindows();
            while (WindowManager.getImageCount() > 0) { ImagePlus imp = WindowManager.getCurrentImage(); if (imp == null) break; imp.changes = false; imp.close(); }
            ResultsTable.getResultsTable().reset();
            String ret;
            // a top-level "return f();" at the very end of a macro that defines functions never returns in 1.54p: the value goes through a variable
            String code = PRELUDE + body.replaceFirst("return (.*);\\s*$", "__out = $1;\nreturn __out;\n");
            try { ret = IJ.runMacro(code); } catch (Throwable t) { ret = "EXCEPTION " + t; }
            items.add("    { \"id\": " + q(id) + ", \"macro\": " + q(body) + ", \"out\": " + q(ret == null ? "" : ret) + " }");
        }
        sb.append(String.join(",\n", items)).append("\n  ]\n}\n");
        Files.createDirectories(out);
        Files.write(out.resolve("particles-golden.json"), sb.toString().getBytes(StandardCharsets.UTF_8));
        System.out.println("wrote " + out.resolve("particles-golden.json"));
        System.exit(0);
    }

    static String q(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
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
