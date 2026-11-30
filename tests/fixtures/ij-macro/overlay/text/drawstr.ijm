setBatchMode(true);
newImage("a", "8-bit black", 200, 100, 1);
makeRectangle(1, 1, 3, 3); Overlay.addSelection; run("Select None");
sizes = newArray(10, 12, 18, 24);
for (i = 0; i < sizes.length; i++) {
  setFont("SansSerif", sizes[i]);
  Overlay.drawString("Hi", 10, 50);
  Overlay.getBounds(Overlay.size - 1, x, y, w, h);
  print(sizes[i] + " " + x + " " + y + " " + w + " " + h);
}
setJustification("center"); Overlay.drawString("Hi", 100, 50); Overlay.getBounds(Overlay.size - 1, x, y, w, h); print("c " + x + " " + y + " " + w + " " + h);
setJustification("right"); Overlay.drawString("Hi", 100, 50); Overlay.getBounds(Overlay.size - 1, x, y, w, h); print("r " + x + " " + y + " " + w + " " + h);
