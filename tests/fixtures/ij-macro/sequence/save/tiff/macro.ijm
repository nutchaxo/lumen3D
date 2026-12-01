newImage("st.tif", "8-bit black", 8, 6, 3);
for (i = 1; i <= 3; i++) { setSlice(i); setPixel(0, 0, i * 10); }
run("Image Sequence... ", "format=TIFF name=img start=0 digits=4 save={ROOT}");
print("title " + getTitle());
list = getFileList("{ROOT}");
Array.print(list);
