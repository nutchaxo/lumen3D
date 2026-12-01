newImage("img", "8-bit ramp", 16, 8, 3);
setSlice(2); run("Add...", "value=40 slice");
run("AVI... ", "compression=Uncompressed frame=5 save={ROOT}a.avi");
print("title " + getTitle());

