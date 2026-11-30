newImage("img", "8-bit black", 64, 48, 1);
for (y = 0; y < 48; y++) for (x = 0; x < 64; x++) setPixel(x, y, (x * 7 + y * 13 + x * y) % 256);
saveAs("Gif", "{ROOT}a.gif");
print("title " + getTitle());

