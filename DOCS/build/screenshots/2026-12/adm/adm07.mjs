// ADM-07 datasets-time-range (P5: window 1 -> 2 typed in the editor, NOT saved)
import { S, LANGS, OUTDIR, shoot } from './common.mjs';
const LIVE = 'live/Demo-Lumen3D-E85-Em1-30min-2ch-4tp';
const b = await S.launch();
for (const lang of LANGS) {
  console.log('ADM-07', lang);
  const p = await S.newPage(b, { lang, height: 950 });
  await S.adminLogin(p, { hash: '#datasets' });
  await p.locator(`.dataset-item[data-id="${LIVE}"]`).click();
  await S.until(async () => {
    const f = p.frames().find((x) => /viewer\.html/.test(x.url()));
    if (!f) return false;
    return f.evaluate(() => {
      if (typeof ViewerApp === 'undefined') return false;
      const c = ViewerApp.getCaptureCanvas && ViewerApp.getCaptureCanvas(); if (!c) return false;
      const w = 80, h = 80, t = document.createElement('canvas'); t.width = w; t.height = h;
      const g = t.getContext('2d'); g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 40) n++;
      return n > 60;
    }).catch(() => false);
  }, { timeout: 120000, every: 2000, what: 'timelapse preview' });
  await S.sleep(2500);
  await p.locator('#sec-time-range').scrollIntoViewIfNeeded();
  await p.fill('#f-time-start', '1');
  await p.fill('#f-time-end', '2');
  await p.locator('#f-time-start-handle').focus();
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft'); // makes the preview show the start handle's frame (1)
  await S.sleep(4000);
  await p.locator('#f-time-start-handle').focus();
  await p.locator('#sec-time-range').scrollIntoViewIfNeeded();
  await S.sleep(800);
  await shoot(p, 'ADM-07', lang, `${OUTDIR[lang]}/datasets-time-range.png`, [
    { sel: '#f-time-track', n: 1, side: 'left' }, { sel: '#f-time-start-handle', n: 2, side: 'top', pad: 3 },
    { sel: '#f-time-start', n: 3, side: 'left', nth: 0 }, { sel: '#f-time-summary', n: 4, side: 'left' },
    { sel: '#btn-time-reset', n: 5, side: 'left' }, { sel: '#preview-frame', n: 6, side: 'inside', noBox: false, pad: -6 } ]);
  await p.context().close();
}
await b.close();
