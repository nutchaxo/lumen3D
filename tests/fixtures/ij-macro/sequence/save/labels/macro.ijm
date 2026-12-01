newImage("st", "8-bit black", 8, 6, 3);
setSlice(1); setMetadata("Label", "one");
setSlice(2); setMetadata("Label", "two/x");
run("Image Sequence... ", "format=TIFF name=st start=0 digits=4 use dir={ROOT}");
list = getFileList("{ROOT}");
Array.print(list);
open("{ROOT}one.tif");
print(getTitle() + " [" + getMetadata("Label") + "]");
