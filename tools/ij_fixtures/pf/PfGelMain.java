import ij.*;
import ij.gui.*;
import ij.measure.*;
import ij.process.*;
import java.awt.Rectangle;
import java.awt.event.MouseEvent;
import java.io.IOException;
import java.lang.reflect.Field;
import java.nio.file.*;
import java.util.*;

/**
 * Package PF, lane gel: goldens of the Analyze > Gels commands, Analyze Line Graph, Surface Plot, Plot XY Profile (ImageJ 1.54p, real classes).
 * Usage: PfGelMain <outDir ending in ij-pf> [group ...]     groups: gel line surface xy
 * Never shipped, never run in CI. The job runs on ONE thread named "Run$_fixtures" (ImageJ reads macro options only there); the gel plots are
 * real image windows (PlotsCanvas), so this needs a desktop session.
 */
public class PfGelMain {
    public static void main(String[] args) throws Exception {
        final Throwable[] err = new Throwable[1];
        Thread t = new Thread(() -> { try { work(args); } catch (Throwable e) { err[0] = e; } }, "Run$_fixtures");
        t.start();
        t.join();
        if (err[0] != null) { err[0].printStackTrace(); System.exit(1); }
        System.out.println("fixtures written: " + Fx.written.size() + " (errors: " + errors.size() + ")");
        for (String e : errors) System.out.println("  ERROR " + e);
        System.exit(0);
    }

    static final List<String> errors = new ArrayList<>();
    static final List<String> dialogs = Collections.synchronizedList(new ArrayList<>());

    /** A dialog nobody expected (a message box of a refused command) is recorded and closed, never waited for. */
    static void startWatchdog() {
        Thread t = new Thread(() -> {
            while (true) {
                try { Thread.sleep(100); } catch (InterruptedException e) { return; }
                for (java.awt.Window w : java.awt.Window.getWindows()) {
                    if (!(w instanceof java.awt.Dialog) || !w.isVisible()) continue;
                    java.awt.Dialog d = (java.awt.Dialog) w;
                    StringBuilder sb = new StringBuilder(d.getTitle() + ":");
                    collect(d, sb);
                    dialogs.add(sb.toString());
                    System.out.println("dialog closed: " + sb);
                    java.awt.EventQueue.invokeLater(d::dispose);
                }
            }
        }, "pf-watchdog");
        t.setDaemon(true);
        t.start();
    }

    static void collect(java.awt.Component c, StringBuilder sb) {
        if (c instanceof java.awt.Label) sb.append(' ').append(((java.awt.Label) c).getText());
        else if (c instanceof ij.gui.MultiLineLabel) { try { for (String l : (String[]) get(c, ij.gui.MultiLineLabel.class, "lines")) sb.append(' ').append(l); } catch (Exception e) { sb.append(" ?"); } }
        if (c instanceof java.awt.Container) for (java.awt.Component k : ((java.awt.Container) c).getComponents()) collect(k, sb);
    }

    static void work(String[] args) throws Exception {
        Locale.setDefault(Locale.ROOT);
        new ij.ImageJ(ij.ImageJ.NO_SHOW);
        Prefs.blackBackground = true;
        Prefs.padEdges = false;
        Prefs.interpolateScaledImages = false;
        Fx.root = Paths.get(args[0]).toAbsolutePath().normalize();
        if (!Fx.root.getFileName().toString().equals("ij-pf")) throw new IllegalArgumentException("outDir must end in ij-pf");
        Set<String> only = new LinkedHashSet<>(Arrays.asList(args).subList(1, args.length));
        startWatchdog();
        for (String g : new String[]{"gel", "line", "surface", "xy"}) {
            if (!only.isEmpty() && !only.contains(g)) continue;
            closeAll();
            switch (g) {
                case "gel": PfGelCases.run(); break;
                case "line": PfLineCases.run(); break;
                case "surface": PfSurfaceCases.run(); break;
                case "xy": PfXyCases.run(); break;
            }
            closeAll();
        }
    }

    interface Body { void run(Fx f) throws Exception; }

    static final Set<String> seen = new HashSet<>();

    /** One fixture file; a failing case writes {"error": ...} and the driver goes on. */
    static void kase(String group, String name, String op, Body b) {
        if (!seen.add(group + "/" + name)) throw new IllegalStateException("duplicate case " + group + "/" + name);
        Fx f = new Fx("gel", group.equals("gel") ? name : group + "_" + name, op);
        try { b.run(f); }
        catch (Throwable e) {
            String msg = e.getClass().getSimpleName() + ": " + e.getMessage();
            f.put("error", msg);
            errors.add(group + "/" + name + " -> " + msg);
            e.printStackTrace();
        }
        finally { try { closeAll(); } catch (Throwable ignore) { } }
        f.write();
    }

    static void closeAll() {
        int[] ids = WindowManager.getIDList();
        if (ids != null) for (int id : ids) {
            ImagePlus i = WindowManager.getImage(id);
            if (i != null) { i.changes = false; i.close(); }
        }
        ImagePlus c = WindowManager.getCurrentImage();
        if (c != null) { c.changes = false; c.close(); }
        WindowManager.setTempCurrentImage(null);
    }

    static Object get(Object o, Class<?> c, String field) throws Exception { Field f = c.getDeclaredField(field); f.setAccessible(true); return f.get(o); }
    static void set(Object o, Class<?> c, String field, Object v) throws Exception { Field f = c.getDeclaredField(field); f.setAccessible(true); f.set(o, v); }

    static List<Object> table(ResultsTable rt, String... cols) {
        List<Object> rows = new ArrayList<>();
        for (int r = 0; r < rt.size(); r++) {
            List<Object> row = new ArrayList<>();
            for (String c : cols) row.add(rt.getValue(c, r));
            rows.add(row);
        }
        return rows;
    }

    static Map<String, Object> imageOf(ImagePlus imp) {
        ImageProcessor ip = imp.getProcessor();
        Map<String, Object> m = J.image(ip);
        m.put("title", imp.getTitle());
        m.put("minThreshold", ip.getMinThreshold() == ImageProcessor.NO_THRESHOLD ? null : (Object) ip.getMinThreshold());
        m.put("maxThreshold", ip.getMaxThreshold() == ImageProcessor.NO_THRESHOLD ? null : (Object) ip.getMaxThreshold());
        Calibration cal = imp.getCalibration();
        m.put("calUnit", cal.getUnit());
        m.put("calPixelWidth", cal.pixelWidth);
        m.put("calPixelHeight", cal.pixelHeight);
        m.put("invertedLut", ip.isInvertedLut());
        return m;
    }

    static MouseEvent mouse(ImageCanvas ic, int id, int x, int y) {
        return new MouseEvent(ic, id, System.currentTimeMillis(), 0, ic.screenX(x), ic.screenY(y), 1, false, MouseEvent.BUTTON1);
    }
}
