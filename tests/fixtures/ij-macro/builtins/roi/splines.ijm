setBatchMode(true);
newImage("r","8-bit black",40,40,1);
Roi.setPolygonSplineAnchors(newArray(5,30,20), newArray(5,10,30));
print(selectionType()); getSelectionCoordinates(x,y); print(x.length);
Roi.getSplineAnchors(ax,ay); print(ax.length+" "+ax[0]+","+ay[0]+" "+ax[2]+","+ay[2]);
Roi.setPolylineSplineAnchors(newArray(5,30,20), newArray(5,10,30));
print(selectionType()); Roi.getSplineAnchors(ax,ay); print(ax.length);
makeRectangle(1,1,4,4); Roi.getSplineAnchors(ax,ay); print(ax.length+" "+ax[1]);
