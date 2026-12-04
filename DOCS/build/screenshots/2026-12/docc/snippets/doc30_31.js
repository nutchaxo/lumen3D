// --- state reset
const paused = await p.locator('.ij-mac-pause:not([hidden]) button').count();
if (paused) { await p.locator('.ij-mac-pause:not([hidden]) button').nth(2).click(); await S.sleep(1500); }
for (const n of [logT, errTitle]) await winClose(n);
if (!(await p.locator('textarea.ij-mac-text').count())) { await menuOpen(MENU_PLUGINS, 0, 6+3); await S.sleep(800); }
const hasFolder = await p.evaluate(()=>/demo-images/.test(document.querySelector('.ij-mac-files')?.innerText||''));
if (!hasFolder) { await p.locator('.ij-mac-files-actions button').first().click(); await S.sleep(2000); }
const code = L==='fr' ? `// Afficher la taille de l'image ouverte
title = getTitle();
getDimensions(width, height, channels, slices, frames);
print("Image : " + title);
print("Taille : " + width + " x " + height + " pixels, " + channels + " canaux");
print("Résultat : " + count);` : `// Report the size of the open image
title = getTitle();
getDimensions(width, height, channels, slices, frames);
print("Image: " + title);
print("Size: " + width + " x " + height + " pixels, " + channels + " channels");
print("Result: " + count);`;
await p.locator('textarea.ij-mac-text').fill(code);
await S.sleep(300);
await p.locator('.ij-mac-toolbar button').first().click();
await S.until(async()=> await p.evaluate(()=>[...document.querySelectorAll('.ij-window-title')].some(t=>/Error|Erreur/i.test(t.textContent))), {timeout:30000, what:'macro error window'});
await S.sleep(1200);
const titles = await p.evaluate(()=>[...document.querySelectorAll('.ij-window-title')].map(t=>t.textContent.trim()));
return titles;
