setBatchMode(true);
img("a", "8-bit", 20, 16, 1);
run("Properties...", "channels=1 slices=1 frames=1 pixel_width=0.5 pixel_height=0.5 voxel_depth=1 unit=um origin=4,6");
run("Set Measurements...", "area centroid redirect=None decimal=3");
makeRectangle(0, 0, 4, 4); run("Measure"); print(d2s(getResult("X", 0), 3) + " " + d2s(getResult("Y", 0), 3));
run("Properties...", "channels=1 slices=1 frames=1 pixel_width=0.5 pixel_height=0.5 voxel_depth=1 unit=um origin=4,6 invert");
run("Measure"); print(d2s(getResult("X", nResults-1), 3) + " " + d2s(getResult("Y", nResults-1), 3));
x = 4; y = 6; toScaled(x, y); print(x + " " + y);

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
