function d() {
  getDimensions(w, h, c, z, t); getVoxelSize(pw, ph, pd, u); getMinAndMax(mn, mx);
  print(getTitle() + " " + w + "x" + h + " c" + c + " z" + z + " t" + t + " bd" + bitDepth() + " cal " + pw + "," + ph + "," + pd + " " + u + " range " + mn + "-" + mx);
  for (i = 1; i <= nSlices; i++) { setSlice(i); print(i + " [" + getInfo("slice.label") + "] " + getPixel(0, 0) + " " + getPixel(getWidth() - 1, getHeight() - 1)); }
  print("dir " + getInfo("image.directory") + " file " + getInfo("image.filename"));
}
run("Image Sequence...", "open={ROOT}seq/ number=2 starting=2 increment=1 scale=100 file=z sort");
d();
