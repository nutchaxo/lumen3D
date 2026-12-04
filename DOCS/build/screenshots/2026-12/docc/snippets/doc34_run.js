await p.evaluate(async()=>{ const r=await navigator.storage.getDirectory(); const d=await r.getDirectoryHandle('demo-images',{create:true}); const f=await d.getFileHandle('results.txt',{create:true}); const w=await f.createWritable(); await w.write('Count: 7\n'); await w.close(); });
const paused0 = await p.locator('.ij-mac-pause:not([hidden]) button').count();
if (paused0) { await p.locator('.ij-mac-pause:not([hidden]) button').nth(2).click(); await S.sleep(1500); }
for (const n of [logT, errTitle]) await winClose(n);
if (!(await p.locator('textarea.ij-mac-text').count())) { await menuOpen(MENU_PLUGINS, 0, 6+3); await S.sleep(800); }
if (!(await p.evaluate(()=>/demo-images/.test(document.querySelector('.ij-mac-files')?.innerText||'')))) { await p.locator('.ij-mac-files-actions button').first().click(); await S.sleep(2000); }
const code = fr ? `// Enregistrer le nombre d'images ouvertes à côté des images
title = getTitle();
count = nImages;
text = "Image : " + title + ", images ouvertes : " + count;
File.saveString(text, "/demo-images/results.txt");
print("results.txt enregistré");` : `// Save the number of open images next to the pictures
title = getTitle();
count = nImages;
text = "Image: " + title + ", open images: " + count;
File.saveString(text, "/demo-images/results.txt");
print("Saved results.txt");`;
await p.locator('textarea.ij-mac-text').fill(code);
await p.locator('.ij-mac-toolbar button').first().click();
await S.until(()=>p.locator('.ij-mac-pause:not([hidden]) button').count(), {timeout:20000, what:'pause card'});
await S.sleep(800);
return 'paused';
