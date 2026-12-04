import { S } from './common.mjs';
import fs from 'fs';
const TMP = new URL('./tmp/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
fs.mkdirSync(TMP, { recursive: true });
const b = await S.launch();
for (const lang of ['fr', 'en', 'es', 'nl']) {
  const p = await S.newPage(b, { lang, width: 1200, height: 690 });
  await p.goto(`${S.BASE}/index.html`, { waitUntil: 'load' });
  await S.until(() => p.evaluate(() => { const h = document.querySelector('h1'); return h && h.textContent.trim().length > 3 && document.documentElement.lang !== undefined; }), { timeout: 30000, what: 'hero' });
  await S.sleep(3500);
  console.log(lang, await p.evaluate(() => document.querySelector('h1').textContent.trim() + ' | ' + [...document.querySelectorAll('a.navbar-link')].map(a => a.textContent.trim()).join(',')));
  await p.screenshot({ path: `${TMP}/home-${lang}.png` });
  await p.context().close();
}
await b.close();
