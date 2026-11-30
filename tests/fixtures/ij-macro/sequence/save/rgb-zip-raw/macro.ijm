newImage("st", "RGB ramp", 4, 2, 2);
run("Image Sequence... ", "format=ZIP name=z dir={ROOT}");
run("Image Sequence... ", "format=Raw name=r dir={ROOT}");
list = getFileList("{ROOT}");
Array.print(list);
