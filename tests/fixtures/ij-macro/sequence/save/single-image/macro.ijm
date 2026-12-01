newImage("one", "8-bit black", 8, 6, 1);
run("Image Sequence... ", "format=TIFF name=s dir={ROOT}");
list = getFileList("{ROOT}");
Array.print(list);
