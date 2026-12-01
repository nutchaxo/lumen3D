setBatchMode(true);
newImage("x", "8-bit ramp", 13, 5, 2);
run("Fire");
run("AVI... ", "compression=Uncompressed frame=7 save={ROOT}a.avi");
