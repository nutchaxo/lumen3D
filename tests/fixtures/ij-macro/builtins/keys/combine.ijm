setBatchMode(true);
newImage("a","8-bit black",40,40,1);
function show() { getSelectionBounds(x,y,w,h); print(selectionType()+" "+getValue("Area")+" "+x+","+y+","+w+","+h+" "+isKeyDown("shift")+isKeyDown("alt")); }
makeRectangle(0,0,4,4); setKeyDown("shift"); makeRectangle(10,10,4,4); show();
makeRectangle(0,0,10,10); setKeyDown("alt"); makeOval(2,2,4,4); show();
makeRectangle(0,0,10,10); setKeyDown("shift"); makeRectangle(5,0,10,10); show();
makeRectangle(0,0,10,10); setKeyDown("shift"); makeRectangle(2,2,3,3); show();
makePolygon(0,0,20,0,0,20); setKeyDown("shift"); makeOval(10,10,10,10); show();
makeOval(0,0,20,20); setKeyDown("alt"); makeRectangle(0,0,10,10); show();
makeRectangle(0,0,10,10); setKeyDown("alt"); makeRectangle(0,0,10,10); show();
makeRectangle(0,0,10,10); setKeyDown("shift"); makeEllipse(10,15,30,15,0.5); show();
makeRectangle(0,0,10,10); setKeyDown("shift"); makeLine(20,20,30,30); print(selectionType()+" "+getValue("Length")+" "+isKeyDown("shift"));
run("Select None"); setKeyDown("shift"); makeRectangle(1,1,3,3); show();
makeRectangle(0,0,10,10); setKeyDown("shift"); makeRectangle(5,5,10,10); getSelectionCoordinates(xs,ys); print(xs.length);
