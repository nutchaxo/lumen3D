setBatchMode(true);
newImage("x", "RGB ramp", 13, 5, 2);
run("AVI... ", "compression=PNG frame=7 save={ROOT}a.avi");
