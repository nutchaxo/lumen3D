setBatchMode(true);
setForegroundColor(1,2,3); setBackgroundColor(4,5,6); setLineWidth(1);
saveSettings();
setForegroundColor(9,9,9); setBackgroundColor(8,8,8);
setOption("BlackBackground", true);
restoreSettings();
print(getValue("rgb.foreground")+" "+getValue("rgb.background"));
saveSettings(); setForegroundColor(200,0,0); saveSettings(); setForegroundColor(0,200,0); restoreSettings(); print(Color.foreground);
