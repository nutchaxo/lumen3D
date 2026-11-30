x = newArray(0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6);
y = newArray(1.2, 1.9, 2.9, 4.1, 5.5, 7.4, 9.1, 11.2, 13.9, 16.2, 19.4, 22.1);
for (i = 0; i < Fit.nEquations; i++) {
  Fit.getEquation(i, name, formula);
  Fit.doFit(name, x, y);
  np = Fit.nParams;
  s = "" + i + " " + np;
  for (k = 0; k < np; k++) { pk = Fit.p(k); s = s + " " + d2s(pk, -6); }
  r2 = Fit.rSquared;
  print(s + " r2=" + d2s(r2, -6));
}
