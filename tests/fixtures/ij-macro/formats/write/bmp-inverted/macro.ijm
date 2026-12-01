newImage("img", "8-bit ramp", 16, 8, 1);
run("Invert LUT");
saveAs("BMP", "{ROOT}a.bmp");
print("title " + getTitle());

