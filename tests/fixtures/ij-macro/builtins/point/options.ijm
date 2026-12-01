setBatchMode(true);
newImage("a","8-bit ramp",20,20,1);
makePoint(1,1,"large red cross"); print(selectionType()+" "+Roi.getStrokeColor+" "+Roi.size+" "+getInfo("selection.color"));
makePoint(2.5,3.5,"small yellow dot"); getSelectionCoordinates(x,y); print(selectionType()+" "+Roi.getStrokeColor+" "+x[0]+" "+y[0]);
makePoint(3,4); print(Roi.getStrokeColor+"|");
makePoint(5,6,"#00ff00 circle extra large"); print(Roi.getStrokeColor);
makeSelection("point small blue dot", newArray(1,5), newArray(2,6)); print(selectionType()+" "+Roi.getStrokeColor+" "+Roi.size);
makeSelection("point", newArray(1,5), newArray(2,6)); print(Roi.getStrokeColor+"|");
makePoint(4,4,"medium magenta hybrid"); print(Roi.getStrokeColor);
