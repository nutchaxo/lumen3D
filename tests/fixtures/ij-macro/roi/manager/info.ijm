setBatchMode(true);
newImage("m","8-bit black",12,12,3);
setSlice(2); makeRectangle(1,1,3,3); roiManager("add");
setSlice(3); makeRectangle(5,5,3,3); roiManager("add");
print(RoiManager.getName(0)+" "+RoiManager.getName(1));
roiManager("select",0); Roi.getPosition(c,z,t); print(c+" "+z+" "+t);
roiManager("remove slice info");
print(RoiManager.getName(0)+" "+RoiManager.getName(1));
roiManager("select",0); Roi.getPosition(c,z,t); print(c+" "+z+" "+t);
