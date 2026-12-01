setBatchMode(true);
newImage("a", "8-bit black", 64, 48, 1);
print(Overlay.hidden);
print(Overlay.indexAt(1, 1));
print(Overlay.getType(0));
Overlay.removeSelection(0);
