import { S } from './common.mjs';
export async function openGraphs(p) {
  await p.click('#btn-graphs');
  await S.until(() => p.evaluate(() => !!document.querySelector('.js-plotly-plot')), { timeout: 90000, every: 1000, what: 'plot' });
  await S.sleep(2500);
}
export function panelBoxes(p) {
  return p.evaluate(() => {
    const bb = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const un = (a) => { const x0 = Math.min(...a.map(r => r.x)), y0 = Math.min(...a.map(r => r.y)), x1 = Math.max(...a.map(r => r.x + r.width)), y1 = Math.max(...a.map(r => r.y + r.height)); return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }; };
    const sels = [...document.querySelectorAll('select')].filter(e => e.offsetParent && e.getBoundingClientRect().x > 330 && e.getBoundingClientRect().y > 150 && e.getBoundingClientRect().y < 200);
    const chips = [...document.querySelectorAll('.graphs-chip')].filter(e => e.offsetParent);
    const cbs = [...document.querySelectorAll('input[type=checkbox]')].filter(e => e.offsetParent && e.getBoundingClientRect().x > 330);
    const plot = document.querySelector('.js-plotly-plot');
    const hdr = [...document.querySelectorAll('button')].filter(e => e.offsetParent && e.getBoundingClientRect().y > 80 && e.getBoundingClientRect().y < 100 && e.getBoundingClientRect().x > 900 && e.getBoundingClientRect().x < 1100);
    return { selects: sels.map(bb), chips: chips.length ? un(chips.map(bb)) : null, cbs: cbs.map(e => bb(e.closest('label') || e)), plot: plot ? bb(plot) : null, hdr: hdr.map(bb) };
  });
}
