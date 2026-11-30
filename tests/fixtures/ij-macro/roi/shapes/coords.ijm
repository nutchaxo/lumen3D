setBatchMode(true);
newImage("c","8-bit black",20,20,1);
makeRectangle(1,1,5,5); setKeyDown("shift"); makeRectangle(10,10,3,3);
getSelectionCoordinates(x,y); s=""; for(i=0;i<x.length;i++) s=s+x[i]+","+y[i]+" "; print(selectionType()+" "+x.length+" "+s);
makeOval(2,2,5,4); getSelectionCoordinates(x,y); print(x.length);
