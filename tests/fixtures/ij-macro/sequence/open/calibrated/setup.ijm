setBatchMode(true);
File.makeDirectory("{ROOT}seq");
for (i = 1; i <= 2; i++) { newImage("x", "8-bit black", 8, 6, 1); setPixel(0, 0, i); setVoxelSize(0.25, 0.5, 1, "um"); saveAs("Tiff", "{ROOT}seq/c" + i + ".tif"); close(); }
