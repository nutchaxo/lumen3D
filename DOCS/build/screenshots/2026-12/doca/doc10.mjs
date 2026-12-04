import { S } from './common.mjs';
import fs from 'fs';
const TMP = new URL('./tmp/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
fs.mkdirSync(TMP, { recursive: true });
const b = await S.launch();
for (const lang of (process.env.LANGS || 'en,fr').split(',')) {
  const mk = () => S.newPage(b, { lang, width: 390, height: 844 });
  let p = await mk();
  await p.goto(`${S.BASE}/index.html`, { waitUntil: 'load' });
  await S.until(() => p.evaluate(() => document.querySelector('h1')?.textContent.trim().length > 3), { what: 'hero' });
  await S.sleep(3000);
  await p.click('.navbar-menu-btn'); await S.sleep(900);
  const links = await p.evaluate(() => { const l = [...document.querySelectorAll('a.navbar-link')].filter(e => e.offsetParent); const r = l.map(e => e.getBoundingClientRect()); const x0 = Math.min(...r.map(a => a.x)), y0 = Math.min(...r.map(a => a.y)), x1 = Math.max(...r.map(a => a.right)), y1 = Math.max(...r.map(a => a.bottom)); return { x: x0, y: y0, width: x1 - x0, height: y1 - y0, n: l.length }; });
  console.log(lang, 'links', JSON.stringify(links));
  await S.capture(p, `${TMP}/m-home-${lang}.png`, { targets: [
    { sel: '.navbar-menu-btn', n: 1, side: 'bottom', pad: 3, dx: -4 },
    { box: links, n: 2, side: 'inside', pad: 6, dx: 130 },
  ] });
  await p.context().close();
  p = await mk();
  await p.goto(`${S.BASE}/explorer.html`, { waitUntil: 'load' });
  await S.sleep(5000);
  await p.screenshot({ path: `${TMP}/m-expl-${lang}.png` });
  await p.context().close();
  p = await mk();
  await S.openViewer(p, '3d/F6TEST-E85');
  await p.screenshot({ path: `${TMP}/m-view-${lang}.png` });
  await p.click('#btn-hamburger'); await S.sleep(900);
  await p.screenshot({ path: `${TMP}/m-menu-${lang}.png` });
  await p.context().close();
}
await b.close();
