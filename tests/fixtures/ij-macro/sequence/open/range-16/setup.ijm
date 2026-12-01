setBatchMode(true);
function mk(dir, name, type, w, h, v) { newImage("x", type, w, h, 1); setPixel(0, 0, v); setPixel(w - 1, h - 1, v + 1); saveAs("Tiff", "{ROOT}" + dir + name); close(); }
File.makeDirectory("{ROOT}seq");
mk("seq/", "a.tif", "16-bit black", 8, 6, 100); mk("seq/", "b.tif", "16-bit black", 8, 6, 4000);
