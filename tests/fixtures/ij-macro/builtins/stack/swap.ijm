setBatchMode(true);
newImage("s","8-bit black",2,2,3);
for (i=1;i<=3;i++) {setSlice(i); setPixel(0,0,i*10); setMetadata("Label","s"+i);}
Stack.swap(1,3);
for (i=1;i<=3;i++) {setSlice(i); print(getPixel(0,0)+" "+getInfo("slice.label"));}
