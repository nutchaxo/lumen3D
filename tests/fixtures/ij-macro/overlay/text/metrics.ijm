setBatchMode(true);
newImage("a", "8-bit black", 400, 200, 1);
sizes = newArray(8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36, 48, 72);
for (i = 0; i < sizes.length; i++) {
  setFont("SansSerif", sizes[i]);
  h = getValue("font.height");
  w = getStringWidth("Hello, World 0123456789");
  makeText("Hi", 5, 6); getSelectionBounds(x, y, sw, sh);
  setFont("SansSerif", sizes[i], "bold");
  wb = getStringWidth("Hello, World 0123456789");
  hb = getValue("font.height");
  print(sizes[i] + " " + h + " " + w + " " + sw + " " + sh + " " + wb + " " + hb);
}
