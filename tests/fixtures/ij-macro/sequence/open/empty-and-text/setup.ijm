File.makeDirectory("{ROOT}empty");
File.makeDirectory("{ROOT}text");
File.saveString("hello", "{ROOT}text/a.txt");
File.makeDirectory("{ROOT}junk");
File.saveString("hello", "{ROOT}junk/a.dat");
