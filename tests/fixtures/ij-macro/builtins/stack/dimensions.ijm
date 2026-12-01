setBatchMode(true);
newImage("s","8-bit black",4,4,12);
Stack.setDimensions(2,3,2); Stack.getDimensions(w,h,c,z,t); print(c+" "+z+" "+t+" "+nSlices+" "+is("hyperstack"));
Stack.setDimensions(1,12,1); Stack.getDimensions(w,h,c,z,t); print(c+" "+z+" "+t+" "+is("hyperstack"));
Stack.setDimensions(5,5,5); Stack.getDimensions(w,h,c,z,t); print(c+" "+z+" "+t);
Stack.setDimensions(3,4,1); Stack.getDimensions(w,h,c,z,t); print(c+" "+z+" "+t+" "+is("composite"));
