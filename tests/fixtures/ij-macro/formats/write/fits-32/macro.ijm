newImage("img", "32-bit ramp", 16, 8, 1);
setPixel(0, 0, -1.5);
saveAs("FITS", "{ROOT}a.fits");
print("title " + getTitle());

