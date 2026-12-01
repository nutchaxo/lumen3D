setBatchMode(true);
newImage("a", "8-bit black", 64, 48, 1);
makeRectangle(1, 1, 5, 5); Overlay.addSelection;
Overlay.getBounds(3, x, y, w, h);
print(x);
Overlay.removeSelection(3);
