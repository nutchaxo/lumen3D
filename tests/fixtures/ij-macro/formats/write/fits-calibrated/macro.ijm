newImage("img", "16-bit ramp", 16, 8, 1);
setVoxelSize(0.5, 0.25, 2, "um");
saveAs("FITS", "{ROOT}a.fits");
print("title " + getTitle());

