import { S, outDir, LANGS } from './common.mjs';
const b = await S.launch();
for (const lang of LANGS) {
  const p = await S.newPage(b, { lang, height: 1060 });
  await p.goto(`${S.BASE}/compare.html?add=3d/F6TEST-E85&add=3d/F5TEST-E85`, { waitUntil: 'load' });
  await S.until(() => p.evaluate(() => {
    const fr = [...document.querySelectorAll('iframe')]; if (fr.length < 2) return false;
    return fr.every((f) => { try { const w = f.contentWindow; const c = w.ViewerApp.getCaptureCanvas(); if (!c) return false; const t = document.createElement('canvas'); t.width = 120; t.height = 90; const g = t.getContext('2d'); g.drawImage(c, 0, 0, 120, 90); const d = g.getImageData(0, 0, 120, 90).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 40) n++; return n > 200; } catch (e) { return false; } });
  }), { timeout: 150000, every: 2000, what: 'panels' });
  await S.sleep(5000);
  await p.click('#compare-plugin-graphs');
  await S.until(() => p.evaluate(() => document.querySelectorAll('.js-plotly-plot .scatterlayer path.js-line').length >= 6), { timeout: 120000, every: 1500, what: 'six curves' });
  await S.sleep(3000);
  const bx = await p.evaluate(() => {
    const bb = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const plot = document.querySelector('.js-plotly-plot');
    let drawer = plot; while (drawer.parentElement && drawer.getBoundingClientRect().width < 1500) drawer = drawer.parentElement;
    let el = plot.previousElementSibling; while (el && !el.textContent.trim()) el = el.previousElementSibling;
    const lg = plot.querySelector('.legend');
    const dr = bb(drawer);
    return { drawer: dr, info: bb(el), infoText: el.textContent, legend: lg ? bb(lg) : null, h: innerHeight };
  });
  console.log(lang, JSON.stringify(bx));
  await S.capture(p, `${outDir(lang, 'ch12')}/graphes-comparer.png`, { targets: [
    { sel: '#compare-plugin-graphs', n: 1, side: 'bottom' },
    { box: { x: bx.drawer.x, y: bx.drawer.y, width: bx.drawer.width, height: Math.min(bx.drawer.height, bx.h - bx.drawer.y) }, n: 2, side: 'tr', pad: 0, dx: -60, dy: 36 },
    { box: bx.legend, n: 3, side: 'top', pad: 3 },
    { box: bx.info, n: 4, side: 'right', pad: 2 },
  ] });
  await p.context().close();
}
await b.close();
