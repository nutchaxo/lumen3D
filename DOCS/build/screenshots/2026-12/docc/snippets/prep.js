// make /tmp/in/ and /tmp/out/ with three small images through a macro
await winClose(recT);
await menuOpen(MENU_PLUGINS, 0, 6+3);   // Edit…
await S.sleep(900);
const prep = `File.makeDirectory("/tmp/in/");
File.makeDirectory("/tmp/out/");
for (i = 1; i <= 3; i++) {
  newImage("sample" + i, "8-bit ramp", 256, 256, 1);
  saveAs("Tiff", "/tmp/in/sample" + i + ".tif");
  close();
}
print("3 images written to /tmp/in/");`;
await p.locator('textarea.ij-mac-text').fill(prep);
await p.locator('.ij-mac-toolbar button').first().click();
await S.sleep(5000);
const st = await p.evaluate(()=>document.querySelector('.ij-mac-status')?.textContent);
const wins = await p.evaluate(()=>[...document.querySelectorAll('.ij-window-title')].map(t=>t.textContent.trim()));
return {st, wins};
