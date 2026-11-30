newImage("st", "32-bit ramp", 4, 2, 2);
run("Image Sequence... ", "format=Text name=t dir={ROOT}");
list = getFileList("{ROOT}");
Array.print(list);
