function d() {
  getDimensions(w, h, c, z, t); getVoxelSize(pw, ph, pd, u);
  s = getTitle() + " " + w + "x" + h + " c" + c + " z" + z + " t" + t + " bd" + bitDepth() + " cal " + pw + "," + ph + "," + pd + " " + u;
  if (bitDepth() != 24) { getMinAndMax(mn, mx); s = s + " range " + mn + "-" + mx; getLut(r, g, b); lut = r.length; for (i = 0; i < r.length; i++) lut = (lut * 31 + r[i] * 3 + g[i] * 5 + b[i] * 7) % 1000003; s = s + " lut " + lut + " inv " + is("Inverting LUT"); }
  print(s);
  for (i = 1; i <= nSlices; i++) { setSlice(i); print(i + " " + getPixel(0, 0) + " " + getPixel(1, 0) + " " + getPixel(getWidth() - 1, getHeight() - 1)); }
  print("dir " + getInfo("image.directory") + " file " + getInfo("image.filename"));
}
run("Raw...", "open={ROOT}r.raw image=[16-bit Unsigned] width=4 height=2 offset=0 number=1 gap=0 white");
d();
run("Raw...", "open={ROOT}r.raw image=[16-bit Signed] width=4 height=2 offset=0 number=1 gap=0 white");
d();
