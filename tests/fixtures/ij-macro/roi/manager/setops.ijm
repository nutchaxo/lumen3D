setBatchMode(true);
newImage("m","8-bit black",30,30,1);
function show(t) { getSelectionBounds(x,y,w,h); print(t+" "+selectionType()+" "+getValue("Area")+" "+x+","+y+","+w+","+h); }
makeRectangle(2,2,10,10); roiManager("add"); makeOval(6,6,12,12); roiManager("add"); makeRectangle(20,20,4,4); roiManager("add");
roiManager("select", newArray(0,1)); roiManager("and"); show("and");
roiManager("select", newArray(0,1)); roiManager("combine"); show("combine");
roiManager("select", newArray(0,1)); roiManager("or"); show("or");
roiManager("select", newArray(0,1)); roiManager("xor"); show("xor");
roiManager("deselect"); roiManager("combine"); show("all");
print(roiManager("count"));
roiManager("select", newArray(0,2)); roiManager("and"); print(selectionType());
