setBatchMode(true);
newImage("r","8-bit ramp",40,40,1);
makeRectangle(2,3,20,10,6);
print(selectionType()+" "+Roi.getType+" "+getValue("Area")+" "+d2s(getValue("Perim."),4)+" "+getValue("Mean"));
getSelectionBounds(bx,by,bw,bh); print(bx+","+by+","+bw+","+bh);
setColor(255); fill(); s=""; for(y=3;y<8;y++) {for(x=2;x<8;x++) s=s+(getPixel(x,y)==255); s=s+"/";} print(s);
makeRectangle(1,1,10,10,20); print(getValue("Area"));
makeRectangle(1,1,10,10,1); print(getValue("Area"));
makeRectangle(0,0,8,6,3); print(getValue("Area")); getSelectionCoordinates(x,y); print(x.length);
