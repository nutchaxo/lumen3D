setBatchMode(true);
File.makeDirectory("{ROOT}seq");
newImage("s", "8-bit black", 8, 6, 3);
for (i = 1; i <= 3; i++) { setSlice(i); setPixel(0, 0, i); }
setSlice(1); setMetadata("Label", "first");
setSlice(2); setMetadata("Label", "a label longer than fifteen");
saveAs("Tiff", "{ROOT}seq/s.tif");
close();
newImage("t", "8-bit black", 8, 6, 1);
setPixel(0, 0, 9);
saveAs("Tiff", "{ROOT}seq/t.tif");
