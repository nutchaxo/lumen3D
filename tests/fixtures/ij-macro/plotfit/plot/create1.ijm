setBatchMode(true);
Plot.create("P3", "x", "y", newArray(2, 4, 8));
Plot.show();
Plot.getValues(x, y); print(x[0] + " " + x[2] + " " + y[2]);
Plot.getLimits(a, b, c, d); print(a + " " + b + " " + c + " " + d);
