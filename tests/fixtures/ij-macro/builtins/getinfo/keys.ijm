setBatchMode(true);
newImage("g","8-bit ramp",64,8,1);
setMetadata("Info","Foo: bar\nBaz = 7\nQux:  spaced \n");
print(getInfo("Foo")+"|"+getInfo("Baz")+"|"+getInfo("Qux")+"|"+getInfo("Nope")+"|");
setAutoThreshold("Otsu dark"); print(getInfo("threshold.method"));
setAutoThreshold("Li"); print(getInfo("threshold.method"));
setAutoThreshold(); print(getInfo("threshold.method"));
Property.set("pk","pv"); print(getInfo("pk"));
print(getInfo("image.title")+"|"+getInfo("image.description")+"|");
