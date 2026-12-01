setBatchMode(true);
newImage("e","8-bit ramp",40,40,1);
makeEllipse(5,10,25,10,0.5);
print(selectionType()+" "+Roi.getType); getSelectionCoordinates(x,y); print(x.length+" "+x[0]+","+y[0]+" "+x[18]+","+y[18]+" "+x[36]+","+y[36]);
List.setMeasurements; print(List.getValue("Area")+" "+d2s(List.getValue("Perim."),4)+" "+d2s(List.getValue("Feret"),4)+" "+List.getValue("Mean"));
getSelectionBounds(bx,by,bw,bh); print(bx+","+by+","+bw+","+bh);
makeEllipse(10,5,20,30,0.3);
print(selectionType()+" "+getValue("Area")+" "+d2s(getValue("Perim."),4)+" "+d2s(getValue("Angle"),4));
