import ij.*;
import ij.gui.*;
import ij.plugin.frame.Recorder;
import java.awt.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.List;
import javax.swing.SwingUtilities;

/**
 * The dialogs of the fiji lane's commands whose texts a macro run never showed: opens each in the REAL Fiji (headful, like DialogKeys) on
 * a stack of frames and records every GenericDialog it shows (title, labels, choices, defaults, the macro keys), through DialogKeys' own
 * public-API walker. A Fiji script (Temporal-Color Code) is run through IJ.runMacroFile. Plugin code is never read.
 * Usage: PfDlgFiji <out.json>   (needs a desktop session; local only; compiled with DialogKeys by run_fiji_dialogs.sh)
 */
public class PfDlgFiji {
    static String lastImages = "";
    interface Pre { void apply(GenericDialog gd, int index); }

    static DialogKeys.Run drive(String cmd, boolean script, DialogKeys.Input in, Pre pre) throws Exception {
        DialogKeys.closeAll();
        DialogKeys.Run r = new DialogKeys.Run();
        DialogKeys.W = 96; DialogKeys.H = 64;
        ImagePlus imp = DialogKeys.build(in); imp.show();
        Thread.sleep(80);
        DialogKeys.recorderText.setText("");
        Thread t = new Thread(() -> {
            try { if (script) IJ.runMacroFile(cmd); else IJ.run(imp, cmd, null); } catch (Throwable e) { r.threw = true; }
        }, "capture-run");
        t.setDaemon(true); t.start();
        long last = System.currentTimeMillis(); int idx = 0;
        while (true) {
            Window w = DialogKeys.newDialog();
            if (w != null) {
                DialogKeys.handled.add(w); last = System.currentTimeMillis();
                Thread.sleep(80);
                if (w instanceof GenericDialog && pre != null) {
                    GenericDialog gd = (GenericDialog) w;
                    DialogKeys.Walk wk = new DialogKeys.Walk(gd);
                    for (Component c : gd.getComponents()) wk.visit(c, gd);
                    DialogKeys.markUnderscored(wk.comps);
                    Map<String, Object> d = DialogKeys.map("kind", "GenericDialog", "title", gd.getTitle(), "components", wk.comps, "processStack", false);
                    r.dialogs.add(d);
                    pre.apply(gd, idx++);
                    DialogKeys.click(gd, "OK");
                } else DialogKeys.handleDialog(w, r);
                Thread.sleep(100);
                continue;
            }
            if (!t.isAlive()) break;
            if (System.currentTimeMillis() - last > 12000) { r.timedOut = true; break; }
            Thread.sleep(40);
        }
        Thread.sleep(60);
        StringBuilder im = new StringBuilder();
        int[] ids = WindowManager.getIDList();
        if (ids != null) for (int id : ids) { ImagePlus o = WindowManager.getImage(id); if (o != null) im.append(o.getTitle()).append(':').append(o.getWidth()).append('x').append(o.getHeight()).append('x').append(o.getStackSize()).append('@').append(o.getBitDepth()).append(';'); }
        lastImages = im.toString();
        DialogKeys.closeAll();
        return r;
    }

    static Choice firstChoice(Container c) {
        for (Component k : c.getComponents()) { if (k instanceof Choice) return (Choice) k; if (k instanceof Container) { Choice x = firstChoice((Container) k); if (x != null) return x; } }
        return null;
    }

    public static void main(String[] a) throws Exception {
        Locale.setDefault(Locale.ROOT);
        new ImageJ(ImageJ.NO_SHOW);
        DialogKeys.installRecorder();
        DialogKeys.baseline = new HashSet<>(Arrays.asList(Window.getWindows()));
        String fiji = System.getProperty("ij.dir", "D:/APT/3A/BIOIMAGING/Fiji");
        DialogKeys.Input frames = new DialogKeys.Input("frames5", 8, 1, 1, 5, null, false, false);
        DialogKeys.Input stack16 = new DialogKeys.Input("frames5-16", 16, 1, 1, 5, null, false, false);
        Map<String, Object> out = new LinkedHashMap<>();
        // Bleach Correction: the method choice, then what each method asks next
        String[] methods = {"Simple Ratio", "Exponential Fit", "Histogram Matching"};
        List<Object> bl = new ArrayList<>();
        for (int m = 0; m < methods.length; m++) {
            final int mm = m;
            DialogKeys.Run r = drive("Bleach Correction", false, frames, (gd, i) -> { if (i == 0) { Choice c = firstChoice(gd); if (c != null) c.select(mm); } });
            bl.add(DialogKeys.map("method", methods[m], "dialogs", r.dialogs, "messages", r.messages, "windows", r.windows, "timedOut", r.timedOut));
        }
        out.put("Bleach Correction", bl);
        List<Object> tc = new ArrayList<>();
        for (DialogKeys.Input in : new DialogKeys.Input[] { frames, stack16 }) {
            DialogKeys.Run r = drive(fiji + "/scripts/Image/Hyperstacks/Temporal-Color_Code.ijm", true, in, null);
            tc.add(DialogKeys.map("input", DialogKeys.inputDescOf(in), "dialogs", r.dialogs, "messages", r.messages, "windows", r.windows, "timedOut", r.timedOut));
        }
        out.put("Temporal-Color Code", tc);
        // what the run leaves open, with and without the "Batch mode? (no image output)" box
        List<Object> tcImages = new ArrayList<>();
        for (int k = 0; k < 2; k++) {
            final boolean batch = k == 1;
            drive(fiji + "/scripts/Image/Hyperstacks/Temporal-Color_Code.ijm", true, frames, (gd, i) -> {
                for (Object cb : gd.getCheckboxes()) if (((Checkbox) cb).getLabel().startsWith("Batch")) ((Checkbox) cb).setState(batch);
            });
            tcImages.add(DialogKeys.map("batch", batch, "images", lastImages));
        }
        out.put("Temporal-Color Code images", tcImages);
        StringBuilder b = new StringBuilder();
        DialogKeys.json(out, b, 0);
        Files.write(Paths.get(a[0]), (b + "\n").getBytes(StandardCharsets.UTF_8));
        System.exit(0);
    }
}
