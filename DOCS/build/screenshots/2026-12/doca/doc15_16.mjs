import { S, outDir, LANGS } from './common.mjs';
import { execFileSync } from 'child_process';
import fs from 'fs';
const b = await S.launch();
const TMP = new URL('./tmp/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
fs.mkdirSync(TMP, { recursive: true });
for (const lang of LANGS) {
  // DOC-15
  let p = await S.newPage(b, { lang, width: 800, height: 540 });
  await p.goto(`${S.BASE}/viewer.html?id=3d/nope`, { waitUntil: 'load' });
  await p.waitForSelector('.viewer-loader-error__back', { timeout: 30000 }); await S.sleep(1500);
  await S.capture(p, `${TMP}/err-pub-${lang}.png`, { targets: [
    { sel: '.viewer-loader-error h3', n: 1, side: 'left', pad: 6 },
    { sel: '.viewer-loader-error__message', n: 2, side: 'right', pad: 4 },
    { sel: '.viewer-loader-error__back', n: 3, side: 'bottom', pad: 3 },
  ] });
  await p.context().close();
  p = await S.newPage(b, { lang, width: 800, height: 540 });
  await p.goto(`${S.BASE}/viewer.html?id=3d/nope&path=3d/nope&mode=admin&hideHeader=true`, { waitUntil: 'load' });
  await p.waitForSelector('.viewer-loader-error__detail', { timeout: 30000 }); await S.sleep(1500);
  await S.capture(p, `${TMP}/err-adm-${lang}.png`, { targets: [
    { sel: '.viewer-loader-error__detail', n: 4, side: 'bottom', pad: 4 },
  ] });
  await p.context().close();
  // DOC-16
  p = await S.newPage(b, { lang, width: 1100, height: 520 });
  await p.goto(`${S.BASE}/nope.html`, { waitUntil: 'load' }); await S.sleep(3500);
  const pp = await p.evaluate(() => { const els = [...document.querySelectorAll('p,h1,a.btn')].filter(e => e.offsetParent); const bb = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); const r = e.tagName === 'A' ? e.getBoundingClientRect() : rg.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }; const code = els.find(e => e.tagName === 'P' && /404/.test(e.textContent)); const btns = els.filter(e => e.tagName === 'A'); const para = els.filter(e => e.tagName === 'P' && e !== code)[0]; const un = (a) => { const x0 = Math.min(...a.map(r => r.x)), y0 = Math.min(...a.map(r => r.y)), x1 = Math.max(...a.map(r => r.x + r.width)), y1 = Math.max(...a.map(r => r.y + r.height)); return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }; }; return { code: bb(code), para: bb(para), btns: un(btns.map(bb)) }; });
  console.log(lang, JSON.stringify(pp));
  await S.capture(p, `${outDir(lang, 'ch18')}/page-404.png`, { targets: [
    { box: pp.code, n: 1, side: 'right', pad: 6 },
    { box: pp.para, n: 2, side: 'right', pad: 4 },
    { box: pp.btns, n: 3, side: 'bottom', pad: 5 },
  ] });
  await p.context().close();
}
await b.close();
