newImage("img", "8-bit ramp", 16, 8, 1);
run("BMP...", "save=[{ROOT}a.bmp]");
run("PGM...", "save=[{ROOT}a.pgm]");
run("FITS...", "save=[{ROOT}a.fits]");
run("Gif...", "save=[{ROOT}a.gif]");
print("title " + getTitle());

