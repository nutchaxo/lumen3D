newImage("img", "8-bit ramp", 16, 8, 1);
run("Fire");
run("AVI... ", "compression=Uncompressed frame=7 save={ROOT}a.avi");
print("title " + getTitle());

