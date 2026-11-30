setBatchMode(true);
newImage("a","8-bit ramp",16,4,1);
Color.getLut(r,g,b); print(r.length+" "+r[10]+" "+g[255]+" "+b[0]);
for (i=0;i<256;i++) {r[i]=255-i; g[i]=0; b[i]=i;}
Color.setLut(r,g,b);
getLut(r2,g2,b2); print(r2[0]+" "+g2[0]+" "+b2[0]+" "+r2[200]+" "+b2[200]);
