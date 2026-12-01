open("{ROOT}p.png");
s = "";
for (x = 0; x < 256; x++) { v = getPixel(x, 0); s = s + ((v >> 16) & 255) + ","; }
print(bitDepth() + " " + s);
