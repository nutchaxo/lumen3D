setBatchMode(true);
newImage("x", "16-bit ramp", 13, 5, 1);
setVoxelSize(0.5, 0.25, 1, "um");
saveAs("FITS", "{ROOT}f.fits");
