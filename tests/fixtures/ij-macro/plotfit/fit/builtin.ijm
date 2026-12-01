x = newArray(1, 2, 3, 4, 5, 6, 7, 8, 9, 10);
y = newArray(2.1, 3.9, 6.2, 7.8, 10.1, 12.2, 13.8, 16.1, 18.0, 20.2);
print(Fit.nEquations);
for (i = 0; i < Fit.nEquations; i++) {
  Fit.getEquation(i, name, formula);
  print(i + " " + name + " | " + formula);
}
Fit.doFit("Straight Line", x, y);
print(Fit.nParams + " " + d2s(Fit.p(0), 9) + " " + d2s(Fit.p(1), 9) + " " + d2s(Fit.rSquared, 9) + " " + d2s(Fit.f(2.5), 9));
Fit.doFit("Exponential", x, y);
print(Fit.nParams + " " + d2s(Fit.p(0), 6) + " " + d2s(Fit.p(1), 6) + " " + d2s(Fit.rSquared, 6));
Fit.doFit(1, x, y);
print(Fit.nParams + " " + d2s(Fit.p(0), 9) + " " + d2s(Fit.p(1), 9) + " " + d2s(Fit.p(2), 9) + " " + d2s(Fit.rSquared, 9));
Fit.doFit("y = a + b*x*x", x, y);
print(Fit.nParams + " " + d2s(Fit.p(0), 5) + " " + d2s(Fit.p(1), 5) + " " + d2s(Fit.rSquared, 5));
Fit.doFit("y = a*sqrt(x) + b", x, y, newArray(1, 1));
print(Fit.nParams + " " + d2s(Fit.p(0), 5) + " " + d2s(Fit.p(1), 5) + " " + d2s(Fit.rSquared, 5));
w = newArray(1, 1, 1, 1, 1, 2, 2, 2, 2, 2);
Fit.doWeightedFit("Straight Line", x, y, w);
print(d2s(Fit.p(0), 9) + " " + d2s(Fit.p(1), 9) + " " + d2s(Fit.rSquared, 9));
