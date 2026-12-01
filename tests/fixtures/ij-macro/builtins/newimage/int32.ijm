setBatchMode(true);
newImage("x","32-bit int ramp",8,8,1);
print(bitDepth()+" "+getPixel(7,0)+" "+getPixel(0,0));
setPixel(1,1,-5); print(getPixel(1,1));
setPixel(2,2,123456); print(getPixel(2,2));
newImage("y","32-bit int black",4,4,1); print(bitDepth()+" "+getPixel(0,0));
