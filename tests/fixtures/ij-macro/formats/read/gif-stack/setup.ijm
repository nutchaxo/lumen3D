setBatchMode(true);
newImage("x", "8-bit ramp", 13, 5, 3);
setSlice(2); run("Add...", "value=40 slice");
setSlice(3); run("Invert", "slice");
saveAs("Gif", "{ROOT}g.gif");
