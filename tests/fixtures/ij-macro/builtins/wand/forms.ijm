setBatchMode(true);
newImage("w","8-bit black",20,20,1);
setColor(200); fillRect(2,2,5,5); fillRect(7,7,3,3); setColor(190); fillRect(12,2,4,4);
function show() { getSelectionCoordinates(xs,ys); s=""; for(i=0;i<xs.length;i++) s=s+xs[i]+","+ys[i]+" "; print(selectionType()+" "+getValue("Area")+" "+s); }
doWand(3,3); show();
doWand(3,3,0,"8-connected"); show();
doWand(3,3,0,"4-connected"); show();
doWand(13,3,20,"Legacy"); show();
doWand(13,3,20,"8-connected"); show();
doWand(0,0); show();
doWand(3,3,0,"8-connected smooth"); print(selectionType()+" "+getValue("Area"));
setThreshold(150,255); doWand(13,3); show();
