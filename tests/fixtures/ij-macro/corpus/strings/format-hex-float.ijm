v = newArray(1, -2.5, 0.1, 0, 255, 1/3, 1e-320, 4.9e-324, 1e300, 2.2250738585072014E-308, 123456.789);
for (i = 0; i < v.length; i++) print(String.format("%a", v[i]) + " " + String.format("%.3a", v[i]) + " " + String.format("%A", v[i]) + " " + String.format("%.1a", v[i]) + " " + String.format("%.12a", v[i]) + " [" + String.format("%14a", v[i]) + "]");
print(String.format("%a", 1/0) + " " + String.format("%a", -1/0) + " " + String.format("%a", NaN) + " " + String.format("%.0a", 1.5) + " " + String.format("%.2a", 1.0078125) + " " + String.format("%.2a", 1.01171875));
