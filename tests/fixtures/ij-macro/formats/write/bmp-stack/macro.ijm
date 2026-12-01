newImage("img", "8-bit ramp", 16, 8, 3);
setSlice(2); run("Add...", "value=9 slice");
saveAs("BMP", "{ROOT}a.bmp");
print("title " + getTitle());

