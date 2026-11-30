setBatchMode(true);
newImage("c","8-bit black",4,4,3,1,1);
Property.set("CompositeProjection","Max");
print(Property.get("CompositeProjection"));
Property.set("CompositeProjection","Sum");
print(Property.getList());
