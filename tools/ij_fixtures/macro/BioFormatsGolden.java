import ij.ImagePlus;
import ij.ImageStack;
import ij.measure.Calibration;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import loci.plugins.BF;
import loci.plugins.in.ImporterOptions;

/**
 * The Bio-Formats Importer of Fiji 2.18 (headless, through its public API BF.openImagePlus(ImporterOptions), the call the importer's
 * macro mode ends in) on the TIFF fixtures of the formats corpus (tests/fixtures/ij-macro/formats/_bio/<case>/in/), described the way
 * the corpus macros describe an image (title, dimensions, bit depth, calibration, hyperstack, display range, the pixels at (0,0), (1,0)
 * and the last corner of every slice). Writes tests/fixtures/ij-macro/bioformats-golden.json. Only Fiji's OUTPUTS are recorded: the
 * Studio uses no Fiji or Bio-Formats code. The macro dialog of the importer cannot run headless (its GenericDialog subclass), hence the
 * API; the options are the ones the macro keys set (color_mode, view, stack_order, split_channels).
 *
 * Usage: BioFormatsGolden <formatsDir> <out.json>      (run_bioformats.sh, Fiji's jars and JDK)   Local only, never CI.
 */
public class BioFormatsGolden {
    static final String[][] CASES = {
        // case id, file, color_mode, view, stack_order, split_channels
        { "ome-default", "_bio/ome-tiff/in/x.ome.tif", "Default", "Hyperstack", "XYCZT", "false" },
        { "ome-composite", "_bio/ome-tiff/in/x.ome.tif", "Composite", "Hyperstack", "XYCZT", "false" },
        { "ome-grayscale", "_bio/ome-tiff/in/x.ome.tif", "Grayscale", "Hyperstack", "XYCZT", "false" },
        { "ome-colorized", "_bio/ome-tiff/in/x.ome.tif", "Colorized", "Hyperstack", "XYCZT", "false" },
        { "ome-split", "_bio/ome-tiff/in/x.ome.tif", "Default", "Hyperstack", "XYCZT", "true" },
        { "ome-standard", "_bio/ome-tiff/in/x.ome.tif", "Default", "Standard ImageJ", "Default", "false" },
        { "ome-xyzct", "_bio/ome-tiff/in/x.ome.tif", "Default", "Hyperstack", "XYZCT", "false" },
        { "lsm-default", "_bio/lsm/in/x.lsm", "Default", "Hyperstack", "XYCZT", "false" },
        { "tif-plain", "_bio/tif/in/s.tif", "Default", "Hyperstack", "XYCZT", "false" },
    };

    public static void main(String[] args) throws Exception {
        Path dir = Paths.get(args[0]);
        StringBuilder sb = new StringBuilder("{\n  \"fiji\": \"2.18.0\", \"generator\": \"tools/ij_fixtures/macro/BioFormatsGolden.java\",\n  \"cases\": {\n");
        boolean first = true;
        for (String[] c : CASES) {
            Path f = dir.resolve(c[1]);
            List<String> lines = new ArrayList<>();
            String error = null;
            try {
                ImporterOptions o = new ImporterOptions();
                o.setId(f.toString());
                o.setColorMode(c[2]);
                o.setStackFormat(c[3].equals("Hyperstack") ? ImporterOptions.VIEW_HYPERSTACK : ImporterOptions.VIEW_STANDARD);
                o.setStackOrder(c[4].equals("Default") ? ImporterOptions.ORDER_DEFAULT : c[4]);
                o.setSplitChannels(Boolean.parseBoolean(c[5]));
                o.setQuiet(true);
                ImagePlus[] imps = BF.openImagePlus(o);
                lines.add("images " + imps.length);
                for (ImagePlus imp : imps) describe(imp, lines);
            } catch (Throwable t) { error = String.valueOf(t); }
            if (!first) sb.append(",\n");
            first = false;
            sb.append("    ").append(q(c[0])).append(": {\"file\": ").append(q(c[1])).append(", \"color_mode\": ").append(q(c[2]))
              .append(", \"view\": ").append(q(c[3])).append(", \"stack_order\": ").append(q(c[4])).append(", \"split_channels\": ").append(c[5])
              .append(", \"error\": ").append(error == null ? "null" : q(error)).append(",\n      \"log\": [");
            for (int i = 0; i < lines.size(); i++) sb.append(i > 0 ? ", " : "").append(q(lines.get(i)));
            sb.append("]}");
        }
        sb.append("\n  }\n}\n");
        Files.write(Paths.get(args[1]), sb.toString().getBytes(StandardCharsets.UTF_8));
        System.exit(0);
    }

    static void describe(ImagePlus imp, List<String> out) {
        int[] d = imp.getDimensions();
        Calibration cal = imp.getCalibration();
        String s = imp.getTitle() + " " + d[0] + "x" + d[1] + " c" + d[2] + " z" + d[3] + " t" + d[4] + " bd" + imp.getBitDepth()
            + " cal " + ij.IJ.d2s(cal.pixelWidth, 4) + "," + ij.IJ.d2s(cal.pixelHeight, 4) + "," + ij.IJ.d2s(cal.pixelDepth, 4) + " " + cal.getUnit()
            + " hyper " + imp.isHyperStack() + " composite " + imp.isComposite()
            + (imp.isComposite() ? " mode " + ((ij.CompositeImage) imp).getModeAsString() : "");
        out.add(s);
        ImageStack st = imp.getStack();
        for (int i = 1; i <= st.getSize(); i++) {
            ij.process.ImageProcessor ip = st.getProcessor(i);
            out.add(i + " [" + st.getSliceLabel(i) + "] " + ip.getPixel(0, 0) + " " + ip.getPixel(1, 0) + " " + ip.getPixel(ip.getWidth() - 1, ip.getHeight() - 1));
        }
        for (int c = 1; c <= d[2]; c++) {
            imp.setPositionWithoutUpdate(c, 1, 1);
            ij.process.LUT lut = imp.isComposite() ? ((ij.CompositeImage) imp).getChannelLut(c) : imp.getProcessor().getLut();
            out.add("channel " + c + " lut " + lutName(lut) + " range " + ij.IJ.d2s(imp.getDisplayRangeMin(), 4) + "-" + ij.IJ.d2s(imp.getDisplayRangeMax(), 4));
        }
    }

    static String lutName(ij.process.LUT lut) {
        if (lut == null) return "null";
        byte[] r = new byte[256], g = new byte[256], b = new byte[256];
        lut.getReds(r); lut.getGreens(g); lut.getBlues(b);
        return (r[255] & 255) + "," + (g[255] & 255) + "," + (b[255] & 255) + ((r[0] & 255) > (r[255] & 255) ? " inverted" : "");
    }

    static String q(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char ch : s.toCharArray()) {
            if (ch == '"' || ch == '\\') b.append('\\').append(ch);
            else if (ch == '\n') b.append("\\n");
            else if (ch < 0x20) b.append(String.format("\\u%04x", (int) ch));
            else b.append(ch);
        }
        return b.append('"').toString();
    }
}
