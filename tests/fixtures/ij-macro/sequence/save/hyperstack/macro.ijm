newImage("hs", "8-bit black", 8, 6, 2, 2, 1);
run("Image Sequence... ", "format=TIFF name=h digits=3 dir={ROOT}");
list = getFileList("{ROOT}");
Array.print(list);
