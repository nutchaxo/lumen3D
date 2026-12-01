setBatchMode(true);
newImage("a", "8-bit black", 60, 30, 1);
setColor(200);
setFont("SansSerif", 12, "plain");
drawString("I", 10, 20);
s = 0; n = 0; minx = 999; maxx = -1; miny = 999; maxy = -1;
for (y = 0; y < 30; y++) for (x = 0; x < 60; x++) { v = getPixel(x, y); if (v > 0) { n++; s += v; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; } }
print(n + " " + minx + " " + maxx + " " + miny + " " + maxy + " " + (s / n));
setJustification("right");
drawString("I", 40, 20);
minx = 999; maxx = -1;
for (y = 0; y < 30; y++) for (x = 30; x < 60; x++) { v = getPixel(x, y); if (v > 0) { if (x < minx) minx = x; if (x > maxx) maxx = x; } }
print(minx + " " + maxx);
makeText("Hello", 5, 6); print(selectionType()); getSelectionBounds(x, y, w, h); print(x + " " + y + " " + h);
