setBatchMode(true);
Plot.create("P1", "X", "Y", newArray(1, 2, 3, 4), newArray(4, 5.5, 7, 0.1));
Plot.getLimits(a, b, c, d); print(a + " " + b + " " + c + " " + d);
Plot.show();
Plot.getValues(x, y); print(x.length + " " + x[0] + " " + y[3] + " " + y[1]);
Plot.getLimits(a, b, c, d); print(a + " " + b + " " + c + " " + d);
Plot.setLimits(0, 10, -1, 8); Plot.getLimits(a, b, c, d); print(a + " " + b + " " + c + " " + d);
n = Plot.getNumObjects; print(n);
