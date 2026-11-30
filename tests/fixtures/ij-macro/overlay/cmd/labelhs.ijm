setBatchMode(true);
newImage("h", "8-bit label", 200, 120, 2, 2, 1);
print(nSlices + " " + getInfo("slice.label"));
setSlice(3); print(getInfo("slice.label"));
print(getPixel(30, 70) + " " + getPixel(70, 70) + " " + getPixel(110, 70) + " " + getPixel(150, 70) + " " + getPixel(20, 60) + " " + getPixel(5, 5));
print(Overlay.size);
