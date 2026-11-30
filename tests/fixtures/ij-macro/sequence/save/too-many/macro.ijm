newImage("st", "8-bit black", 8, 6, 12);
run("Image Sequence... ", "format=TIFF name=s start=0 digits=1 dir={ROOT}");
list = getFileList("{ROOT}");
print(list.length);
