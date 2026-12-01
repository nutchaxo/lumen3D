import ij.*;
import ij.gui.*;
import ij.measure.*;
import ij.process.*;
import java.awt.Frame;
import java.awt.Window;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/**
 * Differential-testing probe of the fiji lane: runs a Fiji command on every case of a text file and writes what it produced,
 * so the Studio's port is compared with the plugin on OUTPUTS only (the plugins are GPL: nothing of theirs is read).
 *   in : one case per two lines  "<id>\t<command>\t<options>\t<w>\t<h>\t<d>\t<bitDepth>[\t<k=v;...>]"  then  base64 of the little-endian pixel data (z-major)
 *        extras: roi=x,y,w,h (rectangle) | cal=px,py,pz (micron) | lut=inv (inverting LUT) | frame (the slices are frames)
 *   out: per case  "CASE <id>", then "IMG <title>\t<w>\t<h>\t<d>\t<bitDepth>\t<base64>" per image the run left (the input first),
 *        "RT <headings>" + "  R <row>" per results-table row, "TXT <title>" + "  H"/"  R" lines per text window, "ERR <exception>".
 * Usage: PfFijiProbe <in> <out>. Local only.
 */
public class PfFijiProbe {
    public static void main(String[] a) throws Exception {
        Locale.setDefault(Locale.ROOT);
        final Throwable[] err = new Throwable[1];
        Thread t = new Thread(() -> { try { work(a); } catch (Throwable e) { err[0] = e; } }, "Run$_probe");
        t.start(); t.join();
        if (err[0] != null) { err[0].printStackTrace(); System.exit(1); }
        System.exit(0);
    }

    static ImagePlus make(String title, int w, int h, int d, int bd, byte[] raw) {
        ImageStack st = new ImageStack(w, h);
        ByteBuffer bb = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN);
        for (int z = 0; z < d; z++) {
            ImageProcessor ip;
            if (bd == 8) { byte[] p = new byte[w * h]; bb.get(p); ip = new ByteProcessor(w, h, p, null); }
            else if (bd == 16) { short[] p = new short[w * h]; for (int i = 0; i < p.length; i++) p[i] = bb.getShort(); ip = new ShortProcessor(w, h, p, null); }
            else { float[] p = new float[w * h]; for (int i = 0; i < p.length; i++) p[i] = bb.getFloat(); ip = new FloatProcessor(w, h, p, null); }
            st.addSlice("", ip);
        }
        return new ImagePlus(title, st);
    }

    static String pack(ImagePlus imp) {
        int w = imp.getWidth(), h = imp.getHeight(), d = imp.getStackSize(), bd = imp.getBitDepth();
        int bpp = bd == 24 ? 3 : bd / 8;
        ByteBuffer bb = ByteBuffer.allocate(w * h * d * bpp).order(ByteOrder.LITTLE_ENDIAN);
        for (int z = 1; z <= d; z++) {
            Object px = imp.getStack().getProcessor(z).getPixels();
            if (px instanceof byte[]) bb.put((byte[]) px);
            else if (px instanceof short[]) { for (short v : (short[]) px) bb.putShort(v); }
            else if (px instanceof float[]) { for (float v : (float[]) px) bb.putFloat(v); }
            else if (px instanceof int[]) { for (int v : (int[]) px) { bb.put((byte) (v >> 16)); bb.put((byte) (v >> 8)); bb.put((byte) v); } }
        }
        return Base64.getEncoder().encodeToString(bb.array());
    }

    static volatile boolean clickOk = false;

    static void clickOkOf(java.awt.Container c) {
        for (java.awt.Component k : c.getComponents()) {
            if (k instanceof java.awt.Button && "OK".equals(((java.awt.Button) k).getLabel())) { java.awt.Button b = (java.awt.Button) k; for (java.awt.event.ActionListener l : b.getActionListeners()) l.actionPerformed(new java.awt.event.ActionEvent(b, java.awt.event.ActionEvent.ACTION_PERFORMED, "OK")); return; }
            if (k instanceof java.awt.Container) clickOkOf((java.awt.Container) k);
        }
    }

    static final List<String> msgs = Collections.synchronizedList(new ArrayList<>());

    static void text(java.awt.Component c, StringBuilder b) {
        if (c instanceof ij.gui.MultiLineLabel) { try { java.lang.reflect.Field fl = ij.gui.MultiLineLabel.class.getDeclaredField("lines"); fl.setAccessible(true); Object v = fl.get(c); if (v instanceof String[]) for (String s : (String[]) v) b.append(s).append(' '); } catch (Throwable e) { b.append("[mll]"); } }
        else if (c instanceof java.awt.Label) b.append(((java.awt.Label) c).getText()).append(' ');
        else if (c instanceof java.awt.TextArea) b.append(((java.awt.TextArea) c).getText()).append(' ');
        else if (c instanceof javax.swing.JLabel) b.append(((javax.swing.JLabel) c).getText()).append(' ');
        else if (c instanceof java.awt.Choice) { java.awt.Choice ch = (java.awt.Choice) c; b.append("[choice "); for (int i = 0; i < ch.getItemCount(); i++) b.append(i == ch.getSelectedIndex() ? "*" : "").append(ch.getItem(i)).append('|'); b.append("] "); }
        else if (c instanceof java.awt.TextField) b.append("[text ").append(((java.awt.TextField) c).getText()).append("] ");
        else if (c instanceof java.awt.Checkbox) b.append("[check ").append(((java.awt.Checkbox) c).getLabel()).append('=').append(((java.awt.Checkbox) c).getState()).append("] ");
        if (c instanceof java.awt.Container) for (java.awt.Component k : ((java.awt.Container) c).getComponents()) text(k, b);
    }

    /** A message box would block the run (nobody clicks OK): record its text and close it. */
    static void startWatchdog() {
        Thread w = new Thread(() -> {
            while (true) {
                try { Thread.sleep(200); } catch (InterruptedException e) { return; }
                for (Window x : Window.getWindows()) if (x instanceof java.awt.Dialog && x.isVisible() && ((java.awt.Dialog) x).isModal()) {
                    StringBuilder b = new StringBuilder(); text(x, b);
                    msgs.add(((java.awt.Dialog) x).getTitle() + ": " + b.toString().trim().replace('\n', ' '));
                    if (clickOk && x instanceof ij.gui.GenericDialog) { clickOkOf(x); } else x.dispose();
                }
            }
        }, "watchdog");
        w.setDaemon(true); w.start();
    }

    static void work(String[] a) throws Exception {
        new ImageJ(ImageJ.NO_SHOW);
        startWatchdog();
        Prefs.blackBackground = true;
        List<String> lines = Files.readAllLines(Paths.get(a[0]), StandardCharsets.UTF_8);
        StringBuilder out = new StringBuilder();
        Set<Window> baseline = new HashSet<>(Arrays.asList(Window.getWindows()));
        for (int i = 0; i + 1 < lines.size(); i += 2) {
            String[] f = lines.get(i).split("\t", -1);
            String id = f[0], cmd = f[1], opts = f[2];
            int w = Integer.parseInt(f[3]), h = Integer.parseInt(f[4]), d = Integer.parseInt(f[5]), bd = Integer.parseInt(f[6]);
            out.append("CASE ").append(id).append('\n');
            try {
                ij.macro.Interpreter.batchMode = true;
                ImagePlus imp = make("in", w, h, d, bd, Base64.getDecoder().decode(lines.get(i + 1)));
                if (f.length > 7 && !f[7].isEmpty()) for (String kv : f[7].split(";")) {
                    String[] p = kv.split("=");
                    if (p[0].equals("cal")) { String[] q = p[1].split(","); Calibration c = imp.getCalibration(); c.pixelWidth = Double.parseDouble(q[0]); c.pixelHeight = Double.parseDouble(q[1]); c.pixelDepth = Double.parseDouble(q[2]); c.setUnit("micron"); }
                    else if (p[0].equals("lut")) imp.getProcessor().invertLut();
                    else if (p[0].equals("ok")) clickOk = p[1].equals("1");
                    else if (p[0].equals("bb")) Prefs.blackBackground = p[1].equals("1");
                    else if (p[0].equals("roi")) { String[] q = p[1].split(","); imp.setRoi(Integer.parseInt(q[0]), Integer.parseInt(q[1]), Integer.parseInt(q[2]), Integer.parseInt(q[3])); }
                    else if (p[0].equals("frame")) { imp.setDimensions(1, 1, d); imp.setOpenAsHyperStack(false); }
                }
                imp.show();
                ResultsTable.getResultsTable().reset();
                if (cmd.startsWith("@")) { if (!opts.isEmpty()) ij.Macro.setOptions(opts); IJ.runMacroFile(cmd.substring(1)); } else IJ.run(imp, cmd, opts);
                out.append("IMG ").append(imp.getTitle()).append('\t').append(imp.getWidth()).append('\t').append(imp.getHeight()).append('\t').append(imp.getStackSize()).append('\t').append(imp.getBitDepth()).append('\t').append(pack(imp)).append('\n');
                int[] ids = ij.macro.Interpreter.getBatchModeImageIDs();
                for (int id2 : ids) {
                    ImagePlus o = ij.macro.Interpreter.getBatchModeImage(id2);
                    if (o == null || o == imp) continue;
                    out.append("IMG ").append(o.getTitle()).append('\t').append(o.getWidth()).append('\t').append(o.getHeight()).append('\t').append(o.getStackSize()).append('\t').append(o.getBitDepth()).append('\t').append(pack(o)).append('\n');
                }
                int[] wids = WindowManager.getIDList();
                if (wids != null) for (int id2 : wids) {
                    ImagePlus o = WindowManager.getImage(id2);
                    if (o == null || o == imp || ij.macro.Interpreter.getBatchModeImage(id2) != null) continue;
                    out.append("IMG ").append(o.getTitle()).append((char) 9).append(o.getWidth()).append((char) 9).append(o.getHeight()).append((char) 9).append(o.getStackSize()).append((char) 9).append(o.getBitDepth()).append((char) 9).append(pack(o)).append((char) 10);
                    o.changes = false; o.close();
                }
                ResultsTable rt = ResultsTable.getResultsTable();
                if (rt != null && rt.size() > 0) {
                    out.append("RT ").append(rt.getColumnHeadings()).append('\n');
                    for (int r = 0; r < rt.size(); r++) out.append("  R ").append(rt.getRowAsString(r)).append('\n');
                }
                for (Window x : Window.getWindows()) if (x.isVisible() && !baseline.contains(x) && !(x instanceof ij.text.TextWindow)) { StringBuilder b = new StringBuilder(); text(x, b); out.append("WIN ").append(x.getClass().getName()).append(' ').append(x instanceof java.awt.Dialog ? ((java.awt.Dialog) x).getTitle() : x instanceof Frame ? ((Frame) x).getTitle() : "").append(" :: ").append(b).append((char) 10); }
                for (Frame fr : Frame.getFrames()) if (fr instanceof ij.text.TextWindow && !baseline.contains(fr)) {
                    ij.text.TextWindow tw = (ij.text.TextWindow) fr;
                    out.append("TXT ").append(tw.getTitle()).append('\n');
                    ij.text.TextPanel tp = tw.getTextPanel();
                    out.append("  H ").append(tp.getColumnHeadings().replace("\n", "\\n")).append('\n');
                    for (int r = 0; r < tp.getLineCount(); r++) out.append("  R ").append(tp.getLine(r)).append('\n');
                    tw.setVisible(false); tw.dispose(); baseline.add(fr);
                }
                for (int id2 : ids) { ImagePlus o = ij.macro.Interpreter.getBatchModeImage(id2); if (o != null && o != imp) o.close(); }
                imp.close();
                ij.macro.Interpreter.batchMode = false;
            } catch (Throwable t) { out.append("ERR ").append(t).append('\n'); }
        }
        Files.write(Paths.get(a[1]), out.toString().getBytes(StandardCharsets.UTF_8));
    }
}
