setBatchMode(true);
newImage("r","8-bit black",10,10,1);
makeRectangle(1,1,2,2);
print(Roi.getStrokeColor+"|"+Roi.getFillColor+"|"+Roi.getDefaultColor+"|"+Roi.getStrokeWidth);
Roi.setStrokeColor(255,0,0); print(Roi.getStrokeColor);
Roi.setStrokeColor("#7f00ff00"); print(Roi.getStrokeColor);
Roi.setFillColor("cyan"); print(Roi.getFillColor+"|"+selectionType());
Roi.setStrokeWidth(2.5); print(Roi.getStrokeWidth);
