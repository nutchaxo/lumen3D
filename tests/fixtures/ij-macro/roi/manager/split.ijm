setBatchMode(true);
newImage("m","8-bit black",30,30,1);
makeRectangle(2,2,5,5); setKeyDown("shift"); makeRectangle(10,10,5,5); setKeyDown("shift"); makeOval(20,2,6,6);
roiManager("add"); roiManager("select",0); roiManager("split");
print(roiManager("count"));
for (i=1;i<roiManager("count");i++) { roiManager("select",i); getSelectionBounds(x,y,w,h); print(i+" "+selectionType()+" "+x+","+y+","+w+","+h+" "+getValue("Area")); }
