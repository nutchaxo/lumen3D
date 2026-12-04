import { S, outDir, LANGS } from './common.mjs';
const b = await S.launch();
const sets = [


  ['barre-2d.png', async (p) => { await p.goto(`${S.BASE}/2d.html?id=2d/DemoxWT-E85-x3.2-241015-1`, { waitUntil: 'load' }); await S.sleep(8000); }],
];
for (const lang of LANGS) {
  for (const [file, open] of sets) {
    const p = await S.newPage(b, { lang, width: file === 'barre-live.png' ? 2200 : 1600 });
    await open(p);
    const clip = await p.evaluate(() => {
      const hs = [...document.querySelectorAll('header button, header a, button, a')].filter(e => e.offsetParent && e.getBoundingClientRect().y < 60 && e.getBoundingClientRect().x > 300 && e.getBoundingClientRect().width > 0);
      const labels = [...document.querySelectorAll('header *')].filter(e => e.children.length === 0 && e.offsetParent && e.getBoundingClientRect().y < 60 && e.getBoundingClientRect().x > 300 && /^(TOOLS|OUTILS|EXPORT|EXPORTER|HERRAMIENTAS)$/i.test(e.textContent.trim()));
      const xs0 = Math.min(...hs.map(e => e.getBoundingClientRect().x), ...labels.map(e => e.getBoundingClientRect().x));
      const xs1 = Math.max(...hs.map(e => e.getBoundingClientRect().right));
      return { x: Math.max(0, xs0 - 12), y: 0, width: xs1 - xs0 + 24, height: 58 };
    });
    if (file === 'barre-2d.png') { const w = await p.evaluate(() => Math.max(...[...document.querySelectorAll('button')].filter(e => e.offsetParent && e.getBoundingClientRect().y > 50 && e.getBoundingClientRect().y < 108).map(e => e.getBoundingClientRect().right))); Object.assign(clip, { x: 0, y: 56, width: w + 12, height: 46 }); }
    console.log(lang, file, JSON.stringify(clip));
    await S.capture(p, `${outDir(lang, 'ch15')}/${file}`, { clip });
    await p.context().close();
  }
}
await b.close();
