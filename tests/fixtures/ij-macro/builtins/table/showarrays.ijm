setBatchMode(true);
x=newArray(1,2,3); y=newArray("a","b","c");
Table.showArrays("Arr", x, y);
print(Table.title+" "+Table.size+" "+Table.headings+" "+Table.getString("y",1));
Table.showArrays("Arr2(indexes)", x);
print(Table.headings);
