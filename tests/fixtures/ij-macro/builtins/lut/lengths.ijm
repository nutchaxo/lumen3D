setBatchMode(true);
newImage("a","8-bit ramp",256,1,1);
r=newArray(16); g=newArray(16); b=newArray(16);
for (i=0;i<16;i++) {r[i]=i*16; g[i]=255; b[i]=0;}
setLut(r,g,b);
getLut(r2,g2,b2); print(r2.length+" "+r2[15]+" "+g2[15]);
r=newArray(100); g=newArray(100); b=newArray(100);
for (i=0;i<100;i++) {r[i]=i; g[i]=2*i; b[i]=300;}
setLut(r,g,b);
getLut(r2,g2,b2); print(r2.length+" "+r2[99]+" "+g2[99]+" "+b2[50]);
