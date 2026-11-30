run("Image Sequence...", "dir={ROOT}seq/ sort open");
print("images " + nImages);
list = getList("image.titles");
for (k = 0; k < list.length; k++) { selectImage(list[k]); print(getTitle() + " " + getPixel(0, 0)); }
