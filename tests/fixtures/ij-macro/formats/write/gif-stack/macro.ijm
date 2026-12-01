newImage("img", "8-bit ramp", 16, 8, 3);
setSlice(2); run("Add...", "value=40 slice");
setSlice(3); run("Invert", "slice");
saveAs("Gif", "{ROOT}a.gif");
print("title " + getTitle());

