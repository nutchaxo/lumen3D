await menuOpen(MENU_PLUGINS, 0, 6+3); await S.sleep(900);
await p.locator('.ij-mac-files-actions button').first().click();
await S.sleep(2500);
const code = fr ? `// Écrire trois fichiers de résultats dans le dossier choisi
for (i = 1; i <= 3; i++) {
  File.saveString("Résultat " + i, "/demo-images/resultat" + i + ".txt");
}
print("3 fichiers écrits");` : `// Write three result files into the chosen folder
for (i = 1; i <= 3; i++) {
  File.saveString("Result " + i, "/demo-images/result" + i + ".txt");
}
print("3 files written");`;
await p.locator('textarea.ij-mac-text').fill(code);
await p.locator('.ij-mac-toolbar button').first().click();
await S.sleep(4000);
await p.screenshot({path: OUT+'ff1.png'});
return await p.evaluate(()=>document.querySelector('.ij-mac-files')?.innerText);
