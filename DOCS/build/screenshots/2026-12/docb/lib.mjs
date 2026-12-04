import * as S from '../lib/shots.mjs';
export { S };
export const OUTB = 'C:/Users/Nutchaxo/AppData/Local/Temp/claude/ce78ef91bcda473d/718bebc3-16ee-473c-81a1-4598b1beba42/scratchpad/docs/shots/docb/out';
export const REPO = 'D:/Coding/WebPlatform/DOCS/documentation';
export const LANGS = (process.env.LANGS || 'en,fr').split(',');
export const outFile = (lang, rel) => `${REPO}/${lang === 'en' ? 'img-en' : 'img'}/${rel}`;

/** Open viewer page up to the Advanced Studio's first dialog (Z Project) and return the dialog locator. */
export async function toZProjectDialog(page, id, { query } = {}) {
  await S.openViewer(page, id, { query });
  await page.evaluate(() => ViewerApp._applyZstackState({ active: true }));
  await S.sleep(1500);
  await page.evaluate(() => ViewerApp.openStudio());
  await page.waitForSelector('#studio-mode-switch:not(.hidden) button', { timeout: 60000 });
  const buttons = page.locator('#studio-mode-switch button');
  await S.until(async () => (await buttons.count()) >= 2 && !(await buttons.nth(1).isDisabled()), { timeout: 60000, what: 'Advanced button' });
  await buttons.nth(1).click();
  const dlg = page.locator('.ij-dialog').first();
  await dlg.waitFor({ state: 'visible', timeout: 90000 });
  await S.sleep(800);
  return dlg;
}

export async function waitImage(page, timeout = 150000) {
  await S.until(() => page.evaluate(() => {
    const c = document.querySelector('canvas.ij-view-canvas');
    if (!c || !c.offsetParent || c.width < 64) return false;
    const w = 120, h = 120, t = document.createElement('canvas'); t.width = w; t.height = h;
    const g = t.getContext('2d'); g.drawImage(c, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 30) return true;
    return false;
  }), { timeout, every: 1000, what: 'an image' });
  await S.sleep(1500);
  await S.until(() => page.evaluate(() => ![...document.querySelectorAll('.ij-progress')].some((e) => e.offsetParent)), { timeout, every: 1000, what: 'load finished' });
  await S.sleep(800);
}

import fs from 'fs';
export const PLUG = `${S.DEMO}/js/modules/studio/advanced-studio/lang`;
export function loadLang(lang) {
  const j = JSON.parse(fs.readFileSync(`${PLUG}/${lang}.json`, 'utf8'));
  const get = (key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), j);
  return (key, vars = {}) => {
    const v = get(key);
    if (typeof v !== 'string') throw new Error('missing lang key ' + key + ' in ' + lang);
    return v.replace(/\{(\w+)\}/g, (_, n) => (vars[n] ?? '{' + n + '}'));
  };
}
export const norm = (s) => s.replace(/…/g, '...').replace(/\s+/g, ' ').trim();
