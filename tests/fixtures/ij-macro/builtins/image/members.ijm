setBatchMode(true);
newImage("abc def","8-bit ramp",10,6,1);
print(Image.title+"|"+Image.name+"|"+Image.width+"|"+Image.height);
setVoxelSize(2,3,4,"um");
getPixelSize(u,pw,ph); print(u+" "+pw+" "+ph);
Image.removeScale();
getPixelSize(u,pw,ph); print(u+" "+pw+" "+ph);
getVoxelSize(w,h,d,u); print(w+" "+h+" "+d+" "+u);
