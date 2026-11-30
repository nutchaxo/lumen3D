// Writes the cases of tests/fixtures/ij-macro/legacy-options/<group>/<case>.ijm (run() option strings of DOCS/studio-advanced/macros/FINISH.md,
// package PC): every case prints what it checks, through a shared library of image builders and a pixel fingerprint appended to it. Then
// tools/ij_fixtures/macro/run_options.sh runs them through ImageJ 1.54p into legacy-options-golden.json. Local only, never CI.
//   node tools/ij_fixtures/macro/gen_options_cases.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'tests', 'fixtures', 'ij-macro', 'legacy-options');
const LIB = `
function val(x, y, k) { return (x*7 + y*13 + k*29) % 200 + 20 + (x*y) % 7; }
function img(title, type, w, h, n) {
  newImage(title, type + " black", w, h, n);
  for (k = 1; k <= n; k++) {
    setSlice(k);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      v = val(x, y, k);
      if (type == "16-bit") v = v * 50;
      else if (type == "32-bit") v = v + 0.25 * ((x + y) % 4);
      else if (type == "RGB") v = (v << 16) | (((v * 3) % 256) << 8) | ((v * 5) % 256);
      setPixel(x, y, v);
    }
  }
  setSlice(1);
}
function blobs(title, w, h) {
  newImage(title, "8-bit black", w, h, 1);
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    v = 20 + (x*3 + y*5) % 11;
    if ((x-8)*(x-8) + (y-7)*(y-7) < 20) v = 200 + (x+y)%30;
    if ((x-24)*(x-24) + (y-14)*(y-14) < 35) v = 180 + (x*y)%40;
    if ((x-12)*(x-12) + (y-20)*(y-20) < 6) v = 150 + x%20;
    if ((x-33)*(x-33) + (y-4)*(y-4) < 9) v = 220;
    setPixel(x, y, v);
  }
}
function wave(title, w, h) {
  newImage(title, "8-bit black", w, h, 1);
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) setPixel(x, y, round(100 + 60*sin(x/2.3)*cos(y/3.1) + (x*y)%5));
}
function fp() {
  s = 0; n = nSlices; w = getWidth(); h = getHeight(); bd = bitDepth(); cur = getSliceNumber();
  for (k = 1; k <= n; k++) {
    setSlice(k);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      v = getPixel(x, y);
      if (bd == 24) v = ((v >> 16) & 255) * 3 + ((v >> 8) & 255) * 5 + (v & 255) * 7;
      s += v * (1 + (x*7 + y*13 + k*3) % 17);
    }
  }
  setSlice(cur);
  print(getTitle() + " " + w + "x" + h + "x" + n + " bd=" + bd + " fp=" + d2s(s, 2));
}
function np() { if (selectionType() == 10) { getSelectionCoordinates(xs, ys); print(xs.length + " " + xs[0] + "," + ys[0]); } else print("none " + selectionType()); run("Select None"); }
function bounds() { getSelectionBounds(bx, by, bw, bh); print("sel " + selectionType() + " " + bx + "," + by + " " + bw + "x" + bh); }
`;
const C = {};
const add = (id, body) => { C[id] = 'setBatchMode(true);\n' + body.trim() + '\n' + LIB; };

// ── legacy rewrites (Macro.setOptions of the plugins)
add('legacy/gauss-radius', `
img("a", "8-bit", 32, 24, 1); run("Gaussian Blur...", "radius=2"); fp();
img("b", "8-bit", 32, 24, 1); run("Gaussian Blur...", "sigma=0.8"); fp();
img("c", "32-bit", 32, 24, 1); run("Gaussian Blur...", "radius=2.5"); fp();
img("d", "32-bit", 32, 24, 1); run("Gaussian Blur...", "sigma=1"); fp();`);
add('legacy/unsharp-gaussian', `
img("a", "8-bit", 32, 24, 1); run("Unsharp Mask...", "gaussian=2.5 mask=0.60"); fp();
img("b", "8-bit", 32, 24, 1); run("Unsharp Mask...", "radius=1 mask=0.60"); fp();`);
add('legacy/fm-noise', `
wave("w", 40, 30);
run("Find Maxima...", "noise=10 output=[Point Selection]"); np();
run("Find Maxima...", "noise=10 strict output=[Point Selection]"); np();
run("Find Maxima...", "noise=10 exclude output=[Point Selection]"); np();
run("Find Maxima...", "noise=10 strict exclude output=[Point Selection]"); np();
run("Find Maxima...", "prominence=10 exclude output=[Point Selection]"); np();
run("Find Maxima...", "prominence=10 strict exclude output=[Point Selection]"); np();`);
add('legacy/fm-above', `
wave("w", 40, 30);
setThreshold(130, 255);
run("Find Maxima...", "prominence=5 above output=[Point Selection]"); np();
run("Find Maxima...", "prominence=5 output=[Point Selection]"); np();
run("Find Maxima...", "prominence=5 above light output=[Point Selection]"); np();`);
add('legacy/setmeas-words', `
img("a", "8-bit", 32, 24, 3);
run("Set Measurements...", "area mean circularity slice redirect=None decimal=3");
makeOval(4, 3, 20, 14); setSlice(2); run("Measure");
print(String.getResultsHeadings);
print(getResult("Slice", 0) + " " + d2s(getResult("Circ.", 0), 3));`);
add('legacy/merge-red', `
img("r", "8-bit", 16, 12, 1); img("g", "8-bit", 16, 12, 1); run("Invert");
run("Merge Channels...", "red=r green=g blue=*None* gray=*None*");
print(nImages); fp();`);
add('legacy/merge-one-rgb', `
img("r", "8-bit", 16, 12, 1);
run("Merge Channels...", "c1=r");
print(getTitle() + " " + bitDepth() + " " + nImages); fp();`);
add('legacy/merge-one', `
img("r", "8-bit", 16, 12, 1);
run("Merge Channels...", "c1=r create");
Stack.getDimensions(w, h, c, z, t); print(getTitle() + " " + c + " " + z + " " + t + " " + nImages + " " + is("composite"));`);
add('legacy/merge-none', `
img("r", "8-bit", 16, 12, 1);
print("before");
run("Merge Channels...", "c1=*None* c2=*None*");
print("after " + nImages);`);
add('legacy/subbg-white', `
img("a", "8-bit", 32, 24, 1); run("Subtract Background...", "rolling=5 white"); fp();
img("b", "8-bit", 32, 24, 1); run("Subtract Background...", "rolling=5 light"); fp();`);
add('legacy/mask-slice', `
img("a", "8-bit", 20, 14, 3); setSlice(2);
setThreshold(100, 255);
run("Convert to Mask", "method=Default background=Dark black slice");
print(nSlices + " " + getSliceNumber()); fp();`);
add('legacy/label-interval0', `
img("a", "8-bit", 30, 20, 3);
run("Label...", "starting=1 interval=0 x=2 y=10 font=8 text=Hi range=1-3 use");
print(Overlay.size);
img("b", "8-bit", 30, 20, 3);
run("Label...", "format=0 starting=1 interval=1 x=2 y=10 font=8 text=A slice=2-3 use");
print(Overlay.size);`);
add('legacy/substack-legacy', `
img("a", "8-bit", 10, 8, 5);
run("Make Substack...", "frames=2-4"); print(getTitle() + " " + nSlices); fp();
img("b", "8-bit", 10, 8, 5);
run("Make Substack...", "channels=2-4"); print(getTitle() + " " + nSlices);`);
add('legacy/ap-legacy', `
blobs("b", 40, 28); setThreshold(100, 255);
run("Analyze Particles...", "minimum=5 maximum=999999 bins=20 show=Nothing display clear");
print(nResults);
run("Analyze Particles...", "size=5-Infinity show=[Overlay Outlines] clear");
print(Overlay.size);`);
add('legacy/rotate-default', `
img("a", "8-bit", 24, 18, 1); run("Rotate... ", "angle=15"); fp();
img("b", "8-bit", 24, 18, 1); run("Rotate... ", "angle=15 grid=1 interpolation=None"); fp();
img("c", "8-bit", 24, 18, 1); run("Rotate... ", "angle=15 interpolate"); fp();
img("d", "8-bit", 24, 18, 1); run("Rotate... ", "angle=15 grid=1 interpolation=Bilinear"); fp();`);
add('legacy/rotate-fill', `
setBackgroundColor(200, 200, 200);
img("a", "8-bit", 24, 18, 1); run("Rotate... ", "angle=15 grid=1 interpolation=None fill"); fp();
img("b", "8-bit", 24, 18, 1); run("Rotate... ", "angle=15 grid=1 interpolation=None"); fp();
img("c", "RGB", 24, 18, 1); run("Rotate... ", "angle=20 grid=1 interpolation=Bilinear fill"); fp();`);
add('legacy/scale-fill', `
setBackgroundColor(180, 180, 180);
img("a", "8-bit", 24, 18, 1); run("Scale...", "x=0.5 y=0.5 interpolation=None fill"); fp();
img("b", "8-bit", 24, 18, 1); run("Scale...", "x=0.5 y=0.5 interpolation=None"); fp();`);
add('legacy/canvas-zero', `
setBackgroundColor(255, 255, 255);
img("a", "8-bit", 20, 14, 1); run("Canvas Size...", "width=26 height=20 position=Center"); fp();
img("b", "8-bit", 20, 14, 1); run("Canvas Size...", "width=26 height=20 position=Center zero"); fp();
img("c", "16-bit", 20, 14, 1); run("Canvas Size...", "width=24 height=16 position=Top-Left"); fp();`);
add('legacy/size-height', `
img("a", "8-bit", 32, 24, 1); run("Size...", "height=12 constrain average interpolation=Bilinear"); print(getWidth() + "x" + getHeight());
img("b", "8-bit", 32, 24, 1); run("Size...", "width=0 height=6 constrain average interpolation=None"); print(getWidth() + "x" + getHeight()); fp();`);
add('legacy/sel-redirect', `
img("a", "8-bit", 24, 18, 1); run("Rotate...", "angle=15 grid=1 interpolation=Bilinear"); fp();
img("b", "8-bit", 24, 18, 1); run("Translate... ", "x=3 y=2 interpolation=None"); fp();
img("c", "8-bit", 24, 18, 1); makeRectangle(2, 3, 8, 6); run("Rotate...", "rotate angle=30"); bounds();`);

// ── calibrated / thresholded contexts (conditional fields)
const CAL = 'run("Properties...", "channels=1 slices=1 frames=1 pixel_width=0.5 pixel_height=0.5 voxel_depth=1 unit=um");';
add('cal/specify-scaled', `
img("a", "8-bit", 40, 30, 1); ${CAL}
run("Specify...", "width=10 height=6 x=2 y=3 scaled"); bounds();
run("Specify...", "width=10 height=6 x=2 y=3"); bounds();
run("Specify...", "width=8 height=4 x=10 y=10 oval centered scaled"); bounds();`);
add('cal/enlarge-pixel', `
img("a", "8-bit", 40, 30, 1); ${CAL}
makeRectangle(10, 8, 6, 4); run("Enlarge...", "enlarge=2 pixel"); bounds();
makeRectangle(10, 8, 6, 4); run("Enlarge...", "enlarge=2"); bounds();`);
add('cal/ap-pixel', `
blobs("b", 40, 28); ${CAL} setThreshold(100, 255);
run("Analyze Particles...", "size=20-Infinity pixel display clear"); print(nResults + " " + d2s(getResult("Area", 0), 3));
run("Analyze Particles...", "size=5-Infinity display clear"); print(nResults + " " + d2s(getResult("Area", 0), 3));
run("Analyze Particles...", "size=0-Infinity circularity=0.50-1.00 show=Nothing display clear exclude"); print(nResults);`);
add('cal/gauss-scaled', `
img("a", "8-bit", 32, 24, 1); ${CAL} run("Gaussian Blur...", "sigma=1 scaled"); fp();
img("b", "8-bit", 32, 24, 1); ${CAL} run("Gaussian Blur...", "sigma=1"); fp();`);
add('cal/straighten-process', `
img("a", "8-bit", 30, 24, 3);
makeLine(3, 4, 25, 18); run("Straighten...", "title=s line=5 process");
print(getTitle() + " " + nSlices + " " + getWidth() + "x" + getHeight());`);
add('cal/reslice-count', `
img("a", "8-bit", 24, 18, 4);
makeLine(2, 3, 20, 15); run("Reslice [/]...", "output=1.000 slice_count=3");
print(nSlices + " " + getWidth() + "x" + getHeight());`);
add('cal/properties-origin', `
img("a", "8-bit", 20, 16, 1);
run("Properties...", "channels=1 slices=1 frames=1 pixel_width=0.5 pixel_height=0.5 voxel_depth=1 unit=um origin=4,6");
run("Set Measurements...", "area centroid redirect=None decimal=3");
makeRectangle(0, 0, 4, 4); run("Measure"); print(d2s(getResult("X", 0), 3) + " " + d2s(getResult("Y", 0), 3));
run("Properties...", "channels=1 slices=1 frames=1 pixel_width=0.5 pixel_height=0.5 voxel_depth=1 unit=um origin=4,6 invert");
run("Measure"); print(d2s(getResult("X", nResults-1), 3) + " " + d2s(getResult("Y", nResults-1), 3));
x = 4; y = 6; toScaled(x, y); print(x + " " + y);`);
add('cal/setscale-global', `
img("a", "8-bit", 20, 16, 1);
run("Set Scale...", "distance=10 known=5 unit=um global");
img("b", "8-bit", 12, 10, 1);
getPixelSize(u, pw, ph); print(u + " " + pw + " " + ph);
run("Set Scale...", "distance=0 known=0 unit=pixel global");
img("c", "8-bit", 12, 10, 1);
getPixelSize(u, pw, ph); print(u + " " + pw + " " + ph);`);
add('cal/coordinates', `
img("a", "8-bit", 20, 16, 1);
run("Coordinates...", "left=10 right=50 top=0 bottom=32");
getPixelSize(u, pw, ph); print(u + " " + pw + " " + ph);
x = 0; y = 0; toScaled(x, y); print(x + " " + y);`);
add('cal/calibrate', `
img("a", "8-bit", 16, 12, 1);
run("Calibrate...", "function=[Straight Line] unit=OD text1=[0 255] text2=[0 1]");
print(d2s(calibrate(100), 4));
getStatistics(area, mean); print(d2s(mean, 4));`);
add('cal/stkstats', `
img("a", "8-bit", 16, 12, 3);
run("Properties...", "channels=1 slices=3 frames=1 pixel_width=0.5 pixel_height=0.5 voxel_depth=2 unit=um");
run("Statistics");
print(String.getResultsHeadings);
print(getResult("Voxels", 0) + " " + d2s(getResult("Mean", 0), 4) + " " + getResult("Min", 0) + " " + getResult("Max", 0) + " " + getResult("Mode", 0) + " " + getResult("Median", 0));`);

// ── stacks
add('stk/subset-delete', `
img("a", "8-bit", 10, 8, 5);
run("Make Subset...", "slices=2-3 delete");
print(getTitle() + " " + nSlices); selectImage("a"); print(nSlices);`);
add('stk/flip-z', `
img("a", "8-bit", 10, 8, 3); run("Flip Z"); fp(); setSlice(1); print(getPixel(2, 2));`);
add('stk/hyperstack-alias', `
run("Hyperstack...", "title=h type=8-bit display=Grayscale width=8 height=6 channels=2 slices=3 frames=1");
Stack.getDimensions(w, h, c, z, t); print(getTitle() + " " + w + " " + h + " " + c + " " + z + " " + t);`);
add('stk/swap', `
img("a", "8-bit", 10, 8, 3); Stack.swap(1, 3); setSlice(1); print(getPixel(2, 2)); setSlice(3); print(getPixel(2, 2)); fp();`);

// ── edit / analyze
add('edit/selprops', `
img("a", "8-bit", 20, 16, 3);
makeRectangle(2, 2, 10, 8);
run("Properties... ", "name=foo position=2 stroke=red width=2 fill=none");
print(Roi.getName + " " + Roi.getStrokeColor + " " + getValue("selection.width"));
Roi.getPosition(c, z, t); print(c + " " + z + " " + t);
makeRectangle(1, 1, 5, 5); run("Properties... ", "name=bar stroke=#00ff00 width=0 fill=#4000ff00");
print(Roi.getName + " " + Roi.getStrokeColor + " " + Roi.getFillColor);`);
add('edit/line-width', `
img("a", "8-bit", 20, 16, 1);
run("Line Width...", "line=3");
makeLine(1, 1, 10, 10); print(getValue("selection.width"));`);
add('edit/enhance-use', `
img("a", "8-bit", 20, 14, 3); run("Enhance Contrast...", "saturated=0.35 normalize process_all use"); fp();
img("b", "8-bit", 20, 14, 3); run("Enhance Contrast...", "saturated=0 equalize process_all"); fp();
img("c", "16-bit", 20, 14, 3); run("Enhance Contrast...", "saturated=1 normalize process_all use"); fp();`);
add('edit/subbg-rgb', `
img("a", "RGB", 24, 18, 1); run("Subtract Background...", "rolling=5"); fp();
img("b", "RGB", 24, 18, 1); run("Subtract Background...", "rolling=5 separate"); fp();
img("c", "RGB", 24, 18, 1); run("Subtract Background...", "rolling=5 light"); fp();`);


add('edit/tool-options', `
img("a", "8-bit", 20, 16, 1);
run("Roi Defaults...", "color=green stroke=3 group=0");
makeRectangle(1, 1, 4, 4); print(Roi.getStrokeColor + " " + Roi.getDefaultColor + " " + getValue("selection.width"));
run("Fonts...", "font=SansSerif size=18 style=Bold");
print(getValue("font.size"));
run("Point Tool...", "type=Hybrid color=Yellow size=Small label counter=0");
run("Wand Tool...", "mode=Legacy tolerance=0");
print("tools ok");`);
add('edit/options-keys', `
run("Input/Output...", "jpeg=85 gif=-1 file=.txt use_file copy_row save_column save_row");
run("Plots...", "width=530 height=300 font=12 draw_ticks minimum=0 maximum=0 interpolate");
run("Misc...", "divide=Infinity");
run("Conversions...", "scale");
print("options ok");`);
add('edit/fresh-start', `
img("a", "8-bit", 20, 16, 1); img("b", "8-bit", 20, 16, 1);
run("Fresh Start");
print(nImages);`);

fs.rmSync(OUT, { recursive: true, force: true });
for (const [id, src] of Object.entries(C)) { const p = path.join(OUT, id + '.ijm'); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, src); }
console.log(Object.keys(C).length + ' cases');
