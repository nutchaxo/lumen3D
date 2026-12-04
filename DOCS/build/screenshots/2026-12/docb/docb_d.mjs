// DOC-18 right half (live demo, Source row with the TIFF) + DOC-26 code-couleur-temporel (live demo stack)
import { S, loadLang, waitImage, mk, dialogBtn, bx, union, dialogClip, out, TMP } from './common.mjs';
const lang = process.argv[2] || 'en';
const only = process.argv[3] || 'all';
const T = loadLang(lang);
const M = (p, k, o) => mk(T)(p, k, o);
const b = await S.launch();
const p = await S.newPage(b, { lang });
await S.openViewer(p, 'live/Demo-Lumen3D-E85-Em1-30min-2ch-4tp');
// the Advanced view reads an axis-aligned plane of the raw volume: not the stabilised (warped) one
await p.selectOption('#select-stabilization', 'off');
await S.sleep(3000);
await p.evaluate(() => ViewerApp._applyZstackState({ active: true }));
await S.sleep(1500);
await p.evaluate(() => ViewerApp.openStudio());
await p.waitForSelector('#studio-mode-switch:not(.hidden) button', { timeout: 60000 });
const buttons = p.locator('#studio-mode-switch button');
await S.until(async () => (await buttons.nth(1).isEnabled()), { timeout: 60000, what: 'Advanced button' });
await buttons.nth(1).click();
const dlg = p.locator('.ij-dialog').first();
await dlg.waitFor({ state: 'visible', timeout: 60000 });
await S.sleep(2500);
const sels = dlg.locator('select');
await sels.nth(0).selectOption({ label: T('proj.max') });
await S.sleep(500);
console.log(await dlg.innerText());
{
  const fields = dlg.locator('.ij-field');
  const f0 = await bx(fields.nth(0)), f1 = await bx(fields.nth(1));
  const targets = [
    { box: union(f0, f1), n: 1, side: 'left', pad: 3 },
    { box: await bx(sels.nth(0)), n: 2, side: 'right', pad: 3 },
    { box: await bx(sels.nth(1)), n: 4, side: 'right', pad: 3 },
    { box: await bx(dlg.locator('input[type=checkbox]').first().locator('xpath=ancestor::div[contains(@class,"ij-field")][1]')), n: 5, side: 'right', pad: 3, dx: -34 },
  ];
  await S.capture(p, `${TMP}/zp-right-${lang}.png`, { clip: await dialogClip(p, 70), targets });
}
if (only === 'all' || only === '26') {
  await sels.nth(0).selectOption({ label: T('proj.stack') });
  await dialogBtn(p, /^OK$/).click();
  await waitImage(p);
  await S.sleep(1500);
  await M(p, ['menu.Image', 'menu.Hyperstacks', 'cmd.fijiTemporalColor']);
  await S.sleep(1500);
  await p.screenshot({ path: `${TMP}/tcc-dlg-${lang}.png` });
  console.log(await p.locator('.ij-dialog').first().innerText().catch(() => 'nodlg'));
  await dialogBtn(p, /^OK$/).click();
  await S.sleep(5000);
  await p.locator('.ij-tab').filter({ hasText: 'colored' }).first().click();
  await S.sleep(1500);
  for (let i = 0; i < 4; i++) await M(p, ['menu.Image', 'menu.Zoom', 'cmd.zoomIn']);
  await p.mouse.move(1500, 880);
  await S.sleep(1000);
  await S.capture(p, out(lang, 'code-couleur-temporel.png'));
}
await b.close();
