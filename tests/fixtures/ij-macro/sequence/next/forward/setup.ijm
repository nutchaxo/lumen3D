setBatchMode(true);
function mk(dir, name, type, w, h, v) { newImage("x", type, w, h, 1); setPixel(0, 0, v); setPixel(w - 1, h - 1, v + 1); saveAs("Tiff", "{ROOT}" + dir + name); close(); }
mk("", "a.tif", "8-bit black", 8, 6, 1); mk("", "b.tif", "8-bit black", 8, 6, 2); File.saveString("x", "{ROOT}c.txt"); mk("", "d.tif", "8-bit black", 8, 6, 4);
