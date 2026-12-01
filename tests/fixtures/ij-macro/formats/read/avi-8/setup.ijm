setBatchMode(true);
newImage("x", "8-bit ramp", 13, 5, 3);
setSlice(2); run("Add...", "value=40 slice");
run("AVI... ", "compression=Uncompressed frame=5 save={ROOT}a.avi");
