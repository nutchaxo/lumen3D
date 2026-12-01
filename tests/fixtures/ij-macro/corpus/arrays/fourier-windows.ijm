a = newArray(1, 3, 2, 5, 4, 7, 6, 8);
w = newArray("None", "Hamming", "Hann", "flat-top");
for (k = 0; k < w.length; k++) { f = Array.fourier(a, w[k]); s = w[k] + ":"; for (i = 0; i < f.length; i++) s = s + " " + f[i]; print(s); }
b = newArray(1, 2, 3, 4, 5, 6);
f = Array.fourier(b); s = "pad6:"; for (i = 0; i < f.length; i++) s = s + " " + f[i]; print(s);
c = newArray(100); for (i = 0; i < 100; i++) c[i] = sin(i / 3) * 10 + i % 7;
f = Array.fourier(c, "Hann"); print("n100 " + f.length + " " + f[0] + " " + f[1] + " " + f[17] + " " + f[63]);
f = Array.fourier(c); print("n100none " + f.length + " " + f[0] + " " + f[5] + " " + f[33]);
f = Array.fourier(c, "Hamming"); print("n100ham " + f[2] + " " + f[40]);
