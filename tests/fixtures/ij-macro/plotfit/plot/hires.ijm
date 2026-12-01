setBatchMode(true);
Plot.create("P4", "x", "y", newArray(1, 2, 3), newArray(1, 4, 9));
Plot.setFrameSize(200, 100);
Plot.show();
Plot.makeHighResolution("HR", 2);
print(getTitle() + " " + getWidth() + " " + getHeight());
