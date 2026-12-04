import { S, outDir, LANGS } from './common.mjs';
import fs from 'fs';
const URL = `${S.BASE}/compare.html?add=3d/F6TEST-E85&add=3d/F5TEST-E85&add=2d/DemoxWT-E85-x3.2-241015-1`;
export async function openCompare(p, url = URL) {
  await p.goto(url, { waitUntil: 'load' });
  await S.until(() => p.evaluate(() => {
    const fr = [...document.querySelectorAll('iframe')];
    if (fr.length < 3) return false;
    return fr.every((f) => {
      const w = f.contentWindow;
      try {
        if (w.ViewerApp && w.ViewerApp.getCaptureCanvas) {
          const c = w.ViewerApp.getCaptureCanvas(); if (!c) return false;
          const t = document.createElement('canvas'); t.width = 120; t.height = 90; const g = t.getContext('2d'); g.drawImage(c, 0, 0, 120, 90);
          const d = g.getImageData(0, 0, 120, 90).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 40) n++;
          return n > 200 && /100\s*%/.test(w.document.getElementById('quality-stream-progress-text')?.textContent || '100%');
        }
        return !!w.App2D && !!w.document.querySelector('canvas');
      } catch (e) { return false; }
    });
  }), { timeout: 150000, every: 2000, what: 'compare panels ready' });
  await S.sleep(4000);
}
if (!process.env.NO_MAIN) {
  const b = await S.launch();
  for (const lang of LANGS) {
    const p = await S.newPage(b, { lang });
    await openCompare(p);
    const boxes = await p.evaluate(() => {
      const bb = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
      const un = (a) => { const x0 = Math.min(...a.map(r => r.x)), y0 = Math.min(...a.map(r => r.y)), x1 = Math.max(...a.map(r => r.x + r.width)), y1 = Math.max(...a.map(r => r.y + r.height)); return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }; };
      const tb = [...document.querySelectorAll('button')].filter(e => e.offsetParent && e.getBoundingClientRect().y < 120 && e.getBoundingClientRect().y > 60);
      const nav = [...document.querySelectorAll('button')].find(e => e.offsetParent && e.getBoundingClientRect().y < 120 && e.getBoundingClientRect().y > 60 && e.getBoundingClientRect().x > 150);
      const tools = [...nav.parentElement.children];
      const tg = [...document.querySelectorAll('button')].filter(e => e.offsetParent && e.getBoundingClientRect().y > 120 && e.getBoundingClientRect().y < 160 && e.getBoundingClientRect().x > 1300);
      const nameEl = [...document.querySelectorAll('*')].find(e => e.offsetParent && !e.children.length && e.textContent.trim() === 'Demo embryo E8.5 (format 6)' && e.getBoundingClientRect().y < 200);
      return { tools: un(tools.map(bb)), toggles: un(tg.map(bb)), name: bb(nameEl) };
    });
    console.log(lang, JSON.stringify(boxes));
    const save = await p.locator('#btn-save-compare-workspace').boundingBox();
    const rest = await p.locator('#btn-restore-compare-workspace').boundingBox();
    const T = 'top';
    await S.capture(p, `${outDir(lang, 'ch12')}/comparer.png`, { targets: [
      { sel: '#btn-add-dataset', n: 1, side: T, dy: 7 },
      { sel: '#compare-tool-chips', n: 2, side: T, dy: 7 },
      { sel: '#btn-compare-studio', n: 3, side: T, dy: 7 },
      { sel: '#compare-plugin-graphs', n: 11, side: T, dy: 7 },
      { sel: '#btn-export-compare', n: 4, side: T, dy: 7 },
      { box: save, n: 5, side: T, dy: 7, dx: -18 },
      { box: rest, n: 5, side: T, dy: 7, dx: 18 },
      { sel: '#compare-layout-mode', n: 6, side: T, dy: 7 },
      { sel: '#compare-quality', n: 7, side: T, dy: 7 },
      { sel: '.compare-sync', n: 8, side: lang === 'fr' ? 'right' : 'top', dy: lang === 'fr' ? 0 : 7 },
      { box: boxes.name, n: 9, side: 'bottom', pad: 5 },
      { box: boxes.toggles, n: 10, side: 'bottom', dx: -20 },
    ] });
    fs.copyFileSync(`${outDir(lang, 'ch12')}/comparer.png`, `${outDir(lang, 'ch03')}/comparer.png`);
    await p.context().close();
  }
  await b.close();
}
