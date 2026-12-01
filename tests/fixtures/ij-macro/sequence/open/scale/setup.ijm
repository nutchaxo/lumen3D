setBatchMode(true);
File.makeDirectory("{ROOT}seq");
for (i = 1; i <= 2; i++) { newImage("x", "8-bit ramp", 8, 6, 1); setVoxelSize(0.5, 0.5, 1, "um"); saveAs("Tiff", "{ROOT}seq/s" + i + ".tif"); close(); }
