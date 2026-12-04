// ADM-01 shell-overview: Datasets tab, F6TEST selected, whole menu visible.
import { S, LANGS, OUTDIR, shoot } from './common.mjs';
const b = await S.launch();
for (const lang of LANGS) {
  console.log('ADM-01', lang);
  const p = await S.newPage(b, { lang, height: 1130 });
  await S.adminLogin(p, { hash: '#datasets' });
  await p.locator('.dataset-item[data-id="3d/F6TEST-E85"]').click();
  // the preview is the real viewer in an iframe: wait for its volume
  await S.until(async () => {
    const f = p.frames().find((x) => /viewer\.html/.test(x.url()));
    if (!f) return false;
    return f.evaluate(() => {
      if (typeof ViewerApp === 'undefined') return false;
      const c = ViewerApp.getCaptureCanvas && ViewerApp.getCaptureCanvas(); if (!c) return false;
      const w = 80, h = 80, t = document.createElement('canvas'); t.width = w; t.height = h;
      const g = t.getContext('2d'); g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) n++;
      return n > 150;
    }).catch(() => false);
  }, { timeout: 120000, every: 2000, what: 'the admin preview volume' });
  await S.sleep(4000);
  await shoot(p, 'ADM-01', lang, `${OUTDIR[lang]}/shell-overview.png`, [
    { sel: '.adm-nav-group[data-group="data"]', n: 1, side: 'right', pad: 2 },
    { sel: '.adm-nav-group[data-group="site"]', n: 2, side: 'right', pad: 2 },
    { sel: '.adm-nav-group[data-group="ext"]', n: 3, side: 'right', pad: 2 },
    { sel: '.adm-nav-group[data-group="system"]', n: 4, side: 'right', pad: 2 },
    { sel: '#topbar-tab-group', n: 5, side: 'bottom' }, { sel: '#btn-theme', n: 6, side: 'tl' },
    { sel: '#btn-lang', n: 7, side: 'tl' }, { sel: '#btn-logout', n: 8, side: 'tl' },
    { sel: '#btn-collapse', n: 9, side: 'right' }, { sel: '#adm-sidebar a[href*="explorer"]', n: 10, side: 'right' } ]);
  await p.context().close();
}
await b.close();
