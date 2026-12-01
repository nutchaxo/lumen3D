setBatchMode(true);
newImage("a", "8-bit black", 64, 48, 1);
Overlay.drawRect(2, 3, 10, 8);
print(Overlay.size);
Overlay.drawEllipse(20, 10, 12.4, 9.6);
Overlay.drawLine(1, 1, 30, 20);
Overlay.moveTo(5, 40); Overlay.lineTo(20, 44); Overlay.lineTo(30, 30);
print(Overlay.size);
Overlay.show;
print(Overlay.size);
for (i = 0; i < Overlay.size; i++) { Overlay.getBounds(i, x, y, w, h); print(i + ": " + Overlay.getType(i) + " " + x + " " + y + " " + w + " " + h); }
Overlay.drawString("Hi", 10, 30);
print(Overlay.size);
Overlay.getBounds(Overlay.size - 1, x, y, w, h); print("text " + Overlay.getType(Overlay.size - 1) + " " + x + " " + y + " " + w);
Overlay.drawRect(0, 0, 4, 4); Overlay.add; print(Overlay.size);
setColor(255, 0, 0); Overlay.drawRect(5, 5, 2, 2); Overlay.show; print(Overlay.size);
