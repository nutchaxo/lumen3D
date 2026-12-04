import { S, outDir, LANGS } from './common.mjs';
import { openGraphs } from './graphs-lib.mjs';
const b = await S.launch();
for (const lang of LANGS) {
  const p = await S.newPage(b, { lang });
  await S.openViewer(p, '3d/F6TEST-E85');
  await openGraphs(p);
  await p.evaluate(() => { const s = [...document.querySelectorAll('select')].filter(e => e.offsetParent && e.getBoundingClientRect().y < 200 && e.getBoundingClientRect().x > 330)[1]; const o = [...s.options].find(o => o.value === 'coloc'); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await S.until(() => p.evaluate(() => !!document.querySelector('.js-plotly-plot .heatmaplayer image, .js-plotly-plot .heatmaplayer .hm')), { timeout: 60000, every: 800, what: 'density map' });
  await S.sleep(2500);
  const bx = await p.evaluate(() => {
    const bb = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const hm = document.querySelector('.js-plotly-plot .heatmaplayer');
    const txt = [...document.querySelectorAll('.js-plotly-plot text')].find(e => /r\s*=/.test(e.textContent) && /M1/.test(e.textContent));
    return { hm: bb(hm), txt: txt ? bb(txt) : null, txtc: txt && txt.textContent };
  });
  console.log(lang, JSON.stringify(bx));
  await S.capture(p, `${outDir(lang, 'ch12')}/graphes-coloc.png`, { targets: [
    { box: bx.hm, n: 1, side: 'inside', pad: -2, dy: 30, dx: -140 },
    { box: bx.txt, n: 2, side: 'right', pad: 3 },
  ] });
  await p.context().close();
}
await b.close();
