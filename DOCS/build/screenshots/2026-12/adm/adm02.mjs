// ADM-02 tab-storage (en, es, nl; fr is kept unless FR=1)
import { S, LANGS, OUTDIR, shoot } from './common.mjs';
const langs = (process.env.LANGS ? LANGS : ['en', 'es', 'nl']);
const b = await S.launch();
for (const lang of langs) {
  console.log('ADM-02', lang);
  const p = await S.newPage(b, { lang, height: 2950 });
  await S.adminLogin(p, { hash: '#storage' });
  await S.until(() => p.evaluate(() => !!document.querySelector('#storage-refresh') && !document.querySelector('#storage-refresh').disabled), { what: 'storage report' });
  await p.click('#storage-refresh');
  await S.sleep(500);
  await S.until(() => p.evaluate(() => !!document.querySelector('#storage-refresh') && !document.querySelector('#storage-refresh').disabled && !!document.querySelector('.adm-table-wrap')), { what: 'recomputed report', timeout: 120000 });
  await S.sleep(1500);
  const bottom = await p.evaluate(() => Math.ceil(document.querySelector('.adm-table-wrap').getBoundingClientRect().bottom) + 40);
  console.log('  bottom', bottom);
  await shoot(p, 'ADM-02', lang, `${OUTDIR[lang]}/tab-storage.png`, [
    { sel: '#storage-refresh', n: 1, side: 'left' },
    { sel: '.adm-storage-bar', n: 2, side: 'right' },
    { sel: '.adm-stat-card', n: 3, side: 'tl', nth: 0 },
    { sel: '.adm-storage-grid .adm-card', n: 4, side: 'tl', nth: 0 },
    { sel: '.adm-table-wrap', n: 5, side: 'tl' } ], { clip: { x: 248, y: 0, width: 1352, height: Math.min(2950, bottom) } });
  await p.context().close();
}
await b.close();
