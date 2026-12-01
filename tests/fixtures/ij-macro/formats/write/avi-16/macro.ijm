newImage("img", "16-bit ramp", 16, 8, 2);
run("AVI... ", "compression=Uncompressed frame=7 save={ROOT}a.avi");
print("title " + getTitle());

