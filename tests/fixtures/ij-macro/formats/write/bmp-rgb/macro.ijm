newImage("img", "RGB ramp", 15, 7, 1);
setPixel(1, 1, 0x123456);
saveAs("BMP", "{ROOT}a.bmp");
print("title " + getTitle());

