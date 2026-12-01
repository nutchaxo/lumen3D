newImage("st.tif", "8-bit black", 8, 6, 3);
run("Image Sequence... ", "format=TIFF save={ROOT}");
list = getFileList("{ROOT}");
Array.print(list);
