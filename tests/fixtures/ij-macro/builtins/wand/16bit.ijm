setBatchMode(true);
newImage("w","16-bit black",12,12,1);
setColor(1000); fillRect(2,2,4,4); setColor(1010); fillRect(6,2,2,2);
doWand(3,3,15,"4-connected"); print(selectionType()+" "+getValue("Area"));
doWand(3,3,5,"8-connected"); print(selectionType()+" "+getValue("Area"));
newImage("f","32-bit black",12,12,1);
setColor(10.25); fillRect(2,2,4,4); setColor(10.75); fillRect(6,2,2,2);
doWand(3,3,0.6,"8-connected"); print(selectionType()+" "+getValue("Area"));
doWand(3,3,0.2,"8-connected"); print(selectionType()+" "+getValue("Area"));
