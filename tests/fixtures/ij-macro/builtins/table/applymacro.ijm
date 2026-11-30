setBatchMode(true);
Table.create("T");
Table.setColumn("A", newArray(1,2,3));
Table.setColumn("B", newArray(10,20,30));
Table.applyMacro("C=A*B; A=A+1;");
print(Table.get("C",2)+" "+Table.get("A",0)+" "+Table.headings);
Table.applyMacro("D=A/4");
print(Table.getString("D",1)+" "+Table.headings);
