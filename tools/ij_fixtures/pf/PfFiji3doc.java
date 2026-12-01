import ij.*;
import ij.measure.*;
import java.awt.Frame;
import java.awt.Window;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/**
 * Differential-testing probe of the 3D Objects Counter (Fiji 2.18.0, GPL: only RUN, never read). Reuses PfFijiProbe's image helpers.
 *   in : per case two lines  "<id>\t<setOptions>\t<options>\t<w>\t<h>\t<d>\t<bitDepth>[\t<k=v;...>]"  then base64 of the pixel data.
 *        setOptions = options of "3D OC Options" (run first, may be empty), options = of "3D Objects Counter";
 *        extras: cal=px,py,pz | lut=inv | frame | other=<w,h,d,bd,base64> (a second image "other", for redirection)
 *   out: "CASE id", "IMG title\tw\th\td\tbd\tbase64" per image left open (not the input), "RT"/"TXT" tables, "LOG <text>" (\n escaped), "MSG", "ERR".
 * Usage: PfFiji3doc <in> <out>.
 */
public class PfFiji3doc {
    public static void main(String[] a) throws Exception {
        Locale.setDefault(Locale.ROOT);
        final Throwable[] err = new Throwable[1];
        Thread t = new Thread(() -> { try { work(a); } catch (Throwable e) { err[0] = e; } }, "Run$_probe");
        t.start(); t.join();
        if (err[0] != null) { err[0].printStackTrace(); System.exit(1); }
        System.exit(0);
    }

    static void img(StringBuilder out, ImagePlus o) {
        out.append("IMG ").append(o.getTitle()).append('\t').append(o.getWidth()).append('\t').append(o.getHeight()).append('\t').append(o.getStackSize()).append('\t').append(o.getBitDepth()).append('\t').append(PfFijiProbe.pack(o)).append('\n');
    }

    static void work(String[] a) throws Exception {
        new ImageJ(ImageJ.NO_SHOW);
        PfFijiProbe.startWatchdog();
        Prefs.blackBackground = true;
        List<String> lines = Files.readAllLines(Paths.get(a[0]), StandardCharsets.UTF_8);
        StringBuilder out = new StringBuilder();
        Set<Window> baseline = new HashSet<>(Arrays.asList(Window.getWindows()));
        for (int i = 0; i + 1 < lines.size(); i += 2) {
            String[] f = lines.get(i).split("\t", -1);
            String id = f[0], setOpts = f[1], opts = f[2];
            int w = Integer.parseInt(f[3]), h = Integer.parseInt(f[4]), d = Integer.parseInt(f[5]), bd = Integer.parseInt(f[6]);
            out.append("CASE ").append(id).append('\n');
            PfFijiProbe.msgs.clear();
            try {
                ImagePlus imp = PfFijiProbe.make("in", w, h, d, bd, Base64.getDecoder().decode(lines.get(i + 1)));
                ImagePlus other = null;
                if (f.length > 7 && !f[7].isEmpty()) for (String kv : f[7].split(";")) {
                    int e = kv.indexOf('='); String k = kv.substring(0, e), v = kv.substring(e + 1);
                    if (k.equals("cal")) { String[] q = v.split(","); Calibration c = imp.getCalibration(); c.pixelWidth = Double.parseDouble(q[0]); c.pixelHeight = Double.parseDouble(q[1]); c.pixelDepth = Double.parseDouble(q[2]); c.setUnit(q.length > 3 ? q[3] : "micron"); }
                    else if (k.equals("lut")) imp.getProcessor().invertLut();
                    else if (k.equals("frame")) { imp.setDimensions(1, 1, d); imp.setOpenAsHyperStack(false); }
                    else if (k.equals("other")) { String[] q = v.split(","); other = PfFijiProbe.make("other", Integer.parseInt(q[0]), Integer.parseInt(q[1]), Integer.parseInt(q[2]), Integer.parseInt(q[3]), Base64.getDecoder().decode(q[4])); }
                }
                if (other != null) other.show();
                imp.show();
                ResultsTable.getResultsTable().reset();
                IJ.log("\\Clear");
                if (!setOpts.isEmpty()) IJ.run(imp, "3D OC Options", setOpts);
                IJ.selectWindow(imp.getID());
                IJ.run(imp, "3D Objects Counter", opts);
                for (int id2 : WindowManager.getIDList() == null ? new int[0] : WindowManager.getIDList()) {
                    ImagePlus o = WindowManager.getImage(id2);
                    if (o == null || o == imp || o == other) continue;
                    img(out, o); o.changes = false; o.close();
                }
                ResultsTable rt = ResultsTable.getResultsTable();
                if (rt != null && rt.size() > 0) {
                    out.append("RT ").append(rt.getColumnHeadings()).append('\n');
                    for (int r = 0; r < rt.size(); r++) out.append("  R ").append(rt.getRowAsString(r)).append('\n');
                }
                for (Frame fr : Frame.getFrames()) if (fr instanceof ij.text.TextWindow && !baseline.contains(fr)) {
                    ij.text.TextWindow tw = (ij.text.TextWindow) fr;
                    if (tw.getTitle().equals("Log")) continue;
                    out.append("TXT ").append(tw.getTitle()).append('\n');
                    ij.text.TextPanel tp = tw.getTextPanel();
                    out.append("  H ").append(tp.getColumnHeadings().replace("\n", "\\n")).append('\n');
                    for (int r = 0; r < tp.getLineCount(); r++) out.append("  R ").append(tp.getLine(r)).append('\n');
                    WindowManager.removeWindow(tw); tw.setVisible(false); tw.dispose();
                }
                String log = IJ.getLog();
                if (log != null && !log.isEmpty()) out.append("LOG ").append(log.replace("\\", "\\\\").replace("\n", "\\n")).append('\n');
                for (String m : PfFijiProbe.msgs) out.append("MSG ").append(m).append('\n');
                if (other != null) { other.changes = false; other.close(); }
                imp.changes = false; imp.close();
            } catch (Throwable t) { out.append("ERR ").append(t).append('\n'); }
        }
        Files.write(Paths.get(a[1]), out.toString().getBytes(StandardCharsets.UTF_8));
    }
}
