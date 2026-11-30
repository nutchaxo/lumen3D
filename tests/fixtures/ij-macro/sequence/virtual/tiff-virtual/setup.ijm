setBatchMode(true);
newImage("s", "16-bit black", 8, 6, 3);
for (i = 1; i <= 3; i++) { setSlice(i); setPixel(0, 0, i * 100); }
saveAs("Tiff", "{ROOT}s.tif");
