setBatchMode(true);
newImage("a", "8-bit ramp", 40, 20, 1);
makeLine(2, 5, 30, 5);
run("Plot Profile");
print(getTitle());
Plot.getValues(x, y); print(x.length + " " + x[0] + " " + x[1] + " " + y[0] + " " + y[27]);
