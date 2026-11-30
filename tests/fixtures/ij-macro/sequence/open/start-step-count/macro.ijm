function d() {
  getDimensions(w, h, c, z, t); getVoxelSize(pw, ph, pd, u); getMinAndMax(mn, mx);
  print(getTitle() + " " + w + "x" + h + " c" + c + " z" + z + " t" + t + " bd" + bitDepth() + " cal " + pw + "," + ph + "," + pd + " " + u + " range " + mn + "-" + mx);
  for (i = 1; i <= nSlices; i++) { setSlice(i); print(i + " [" + getInfo("slice.label") + "] " + getPixel(0, 0) + " " + getPixel(getWidth() - 1, getHeight() - 1)); }
  print("dir " + getInfo("image.directory") + " file " + getInfo("image.filename"));
}
File.openSequence("{ROOT}seq/", "start=2 step=2 count=1");
d();
close();
File.openSequence("{ROOT}seq/", "start=2 step=2");
d();
