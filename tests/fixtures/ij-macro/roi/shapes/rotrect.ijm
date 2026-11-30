setBatchMode(true);
newImage("r","8-bit ramp",40,40,1);
makeRotatedRectangle(5,5,25,15,6);
print(selectionType()+" "+Roi.getType); getSelectionCoordinates(x,y); s=""; for(i=0;i<x.length;i++) s=s+d2s(x[i],4)+","+d2s(y[i],4)+" "; print(x.length+" "+s);
print(getValue("Area")+" "+d2s(getValue("Perim."),4)+" "+d2s(getValue("Feret"),4)+" "+getValue("Mean"));
getSelectionBounds(bx,by,bw,bh); print(bx+","+by+","+bw+","+bh);
makeRotatedRectangle(10,20,30,20,4);
print(selectionType()+" "+getValue("Area")+" "+getValue("Perim."));
