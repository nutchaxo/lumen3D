setBatchMode(true);
newImage("x", "8-bit ramp", 13, 5, 4);
for (i = 1; i <= 4; i++) { setSlice(i); run("Add...", "value=" + i + " slice"); }
run("AVI... ", "compression=Uncompressed frame=5 save={ROOT}a.avi");
