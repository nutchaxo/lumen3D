newImage("st", "16-bit ramp", 8, 6, 3);
run("Image Sequence... ", "format=PNG name=p start=5 digits=2 dir={ROOT}");
list = getFileList("{ROOT}");
Array.print(list);
