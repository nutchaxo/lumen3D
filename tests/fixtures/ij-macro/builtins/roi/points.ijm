setBatchMode(true);
newImage("r","8-bit black",10,10,3);
makeSelection("point", newArray(1,3), newArray(2,4));
print(Roi.getPointPosition(0)+" "+Roi.getPointPosition(1));
