setBatchMode(true);
function mk(dir, name, type, w, h, v) { newImage("x", type, w, h, 1); setPixel(0, 0, v); setPixel(w - 1, h - 1, v + 1); saveAs("Tiff", "{ROOT}" + dir + name); close(); }
File.makeDirectory("{ROOT}seq");
mk("seq/", "z1.tif", "8-bit black", 8, 6, 10); mk("seq/", "z2.tif", "8-bit black", 8, 6, 20); mk("seq/", "z10.tif", "8-bit black", 8, 6, 30); mk("seq/", "a3.tif", "8-bit black", 8, 6, 40);
File.saveString("x", "{ROOT}seq/notes.txt");
File.saveString("x", "{ROOT}seq/.hidden.tif");
File.makeDirectory("{ROOT}seq/sub");
mk("seq/sub/", "in.tif", "8-bit black", 8, 6, 77);
File.saveString("x", "{ROOT}seq/Thumbs.db");
