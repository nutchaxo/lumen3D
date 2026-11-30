setBatchMode(true);
img("a", "8-bit", 20, 16, 3);
makeRectangle(2, 2, 10, 8);
run("Properties... ", "name=foo position=2 stroke=red width=2 fill=none");
print(Roi.getName + " " + Roi.getStrokeColor + " " + getValue("selection.width"));
Roi.getPosition(c, z, t); print(c + " " + z + " " + t);
makeRectangle(1, 1, 5, 5); run("Properties... ", "name=bar stroke=#00ff00 width=0 fill=#4000ff00");
print(Roi.getName + " " + Roi.getStrokeColor + " " + Roi.getFillColor);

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
