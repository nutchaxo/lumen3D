newImage("st", "8-bit ramp", 8, 6, 2);
run("Image Sequence... ", "format=BMP name=b dir={ROOT}");
run("Image Sequence... ", "format=PGM name=p dir={ROOT}");
run("Image Sequence... ", "format=GIF name=g dir={ROOT}");
run("Image Sequence... ", "format=FITS name=f dir={ROOT}");
list = getFileList("{ROOT}");
Array.print(list);
