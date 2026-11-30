setBatchMode(true);
function mk(dir, name, type, w, h, v) { newImage("x", type, w, h, 1); setPixel(0, 0, v); setPixel(w - 1, h - 1, v + 1); saveAs("Tiff", "{ROOT}" + dir + name); close(); }
File.makeDirectory("{ROOT}seq");
mk("seq/", "a.tif", "8-bit black", 8, 6, 10); mk("seq/", "b.tif", "16-bit black", 8, 6, 1000); mk("seq/", "c.tif", "32-bit black", 8, 6, -2.5); mk("seq/", "d.tif", "RGB black", 8, 6, 200);
