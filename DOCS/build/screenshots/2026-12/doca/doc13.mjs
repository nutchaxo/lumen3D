import { S, outDir, LANGS } from './common.mjs';
import { openGraphs, panelBoxes } from './graphs-lib.mjs';
const b = await S.launch();
for (const lang of LANGS) {
  const p = await S.newPage(b, { lang });
  await S.openViewer(p, '3d/F6TEST-E85');
  await p.click('[data-tool="measure"]');
  await S.sleep(500);
  const click = async (x, y) => { await p.mouse.move(x, y); await S.sleep(300); await p.mouse.click(x, y); await S.sleep(1200); };
  await click(780, 520); await click(1000, 640);
  await click(900, 330); await click(1060, 470);
  await p.mouse.click(1352, 739); await S.sleep(800);
  await p.click('[data-tool="navigate"]'); await S.sleep(500);
  await p.mouse.move(700, 500);
  await p.mouse.wheel(0, 300); await S.sleep(1200);
  await p.mouse.down({ button: 'right' }); await p.mouse.move(900, 520, { steps: 10 }); await p.mouse.move(1130, 600, { steps: 10 }); await p.mouse.up({ button: 'right' });
  await S.sleep(2000);
  await p.click('#btn-graphs');
  await S.until(() => p.evaluate(() => !!document.querySelector('.js-plotly-plot')), { timeout: 90000, what: 'plot' });
  // table "line"
  await p.evaluate(() => { const s = [...document.querySelectorAll('select')].filter(e => e.offsetParent && e.getBoundingClientRect().y < 200 && e.getBoundingClientRect().x > 330)[0]; s.value = 'line'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await S.sleep(4000);
  await S.until(() => p.evaluate(() => !!document.querySelector('.js-plotly-plot .scatterlayer path.js-line')), { timeout: 60000, what: 'line plot' });
  await S.sleep(2000);
  const bx = await p.evaluate(() => {
    const bb = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const plot = document.querySelector('.js-plotly-plot');
    let info = plot.parentElement; let el = plot.previousElementSibling; while (el && !el.textContent.trim()) el = el.previousElementSibling;
    return { plot: bb(plot), info: el ? bb(el) : null, infoText: el && el.textContent };
  });
  console.log(lang, JSON.stringify(bx));
  await S.capture(p, `${outDir(lang, 'ch12')}/graphes-ligne.png`, { targets: [
    { box: { x: 1105, y: 440, width: 440, height: 280 }, n: 1, side: 'top', pad: 0, noBox: false },
    { box: bx.plot, n: 2, side: 'tr', pad: 0, dx: -30, dy: 24 },
    { box: bx.info, n: 3, side: 'tr', pad: 2 },
  ] });
  await p.context().close();
}
await b.close();
