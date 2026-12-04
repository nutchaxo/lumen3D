// ADM-08 tab-plugins, ADM-09 tab-marketplace, ADM-12 tab-updates
import { S, LANGS, OUTDIR, shoot } from './common.mjs';
const only = (process.env.ONLY || '08,09,12').split(',');
const CL = { x: 248, y: 0, width: 1352 };
const b = await S.launch();
for (const lang of LANGS) {
  console.log('lang', lang);
  const out = (f) => `${OUTDIR[lang]}/${f}`;
  if (only.includes('08')) {
    const p = await S.newPage(b, { lang, height: 2500 });
    await S.adminLogin(p, { hash: '#plugins' });
    await S.until(() => p.evaluate(() => document.querySelectorAll('.adm-plugin-row').length >= 30), { timeout: 90000, what: 'plugin rows' });
    await S.sleep(1500);
    const info = await p.evaluate(() => {
      const box = (r) => ({ x: r.x, y: r.y, width: r.width, height: r.height });
      const cards = [...document.querySelectorAll('#plugins-root .adm-card')].map((c) => ({ box: box(c.getBoundingClientRect()), head: c.querySelector('.adm-card-head').innerText.replace(/\s+/g, ' ').trim() }));
      const row = document.querySelector('.adm-plugin-row');
      const nm = row.querySelector('.adm-plugin-name');
      const rg = document.createRange(); rg.selectNodeContents(nm.firstChild);
      const rev = document.querySelector('.adm-revoke');
      const last = cards[cards.length - 1].box;
      return { cards, row: box(row.getBoundingClientRect()), rowText: nm.firstChild.textContent.trim(), name: box(rg.getBoundingClientRect()),
        tag: box(nm.querySelector('.adm-tag').getBoundingClientRect()), tagText: nm.querySelector('.adm-tag').textContent.trim(),
        sw: box(row.querySelector('.adm-switch').getBoundingClientRect()), count: box(document.querySelector('.adm-card-count').getBoundingClientRect()), countText: document.querySelector('.adm-card-count').textContent.trim(),
        rev: rev ? box(rev.getBoundingClientRect()) : null, revText: rev ? rev.innerText.trim() : null, bottom: Math.ceil(last.y + last.height) + 40 };
    });
    console.log('  cards', info.cards.map((c) => c.head).join(' | '));
    const T = info.cards.map((c) => ({ box: c.box, n: 1, side: 'tl', text: c.head }));
    await shoot(p, 'ADM-08', lang, out('tab-plugins.png'), [
      ...T, { box: info.count, n: 2, side: 'left', text: info.countText }, { box: info.row, n: 3, side: 'left', dx: 24, text: info.rowText + ' (row)' },
      { box: info.name, n: 4, side: 'top', text: info.rowText + ' + ' + info.tagText }, { box: info.sw, n: 5, side: 'left', text: '(switch)' },
      ...(info.rev ? [{ box: info.rev, n: 6, side: 'left', text: info.revText }] : []) ], { clip: { ...CL, height: Math.min(2500, info.bottom) } });
    await p.context().close();
  }
  if (only.includes('09')) {
    const p = await S.newPage(b, { lang, height: 1700 });
    await S.adminLogin(p, { hash: '#marketplace' });
    await S.until(() => p.evaluate(() => document.querySelectorAll('#marketplace-root .adm-card').length >= 25), { timeout: 90000, what: 'catalog cards' });
    await S.sleep(1500);
    // scroll so that the row of Advanced Studio is on top and Graphs is still visible
    const card = (name) => p.locator('#marketplace-root .adm-card', { hasText: name }).first();
    const y0 = await p.evaluate(() => { const c = [...document.querySelectorAll('#marketplace-root .adm-card')].find((x) => /Advanced Studio/.test(x.innerText)); return c.getBoundingClientRect().top; });
    await p.evaluate((y) => { const sc = document.querySelector('.adm-main, main, #adm-content') ; (document.scrollingElement || document.body).scrollBy(0, y - 80); document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 200 && getComputedStyle(e).overflowY !== 'visible' && e.contains(document.querySelector('#marketplace-root'))) e.scrollTop += y - 80; }); }, y0);
    await S.sleep(800);
    const pos = await p.evaluate(() => ['Advanced Studio', 'Graphs'].map((n) => { const c = [...document.querySelectorAll('#marketplace-root .adm-card')].find((x) => x.querySelector('div')?.innerText.includes(n) && x.innerText.indexOf(n) < 60); const r = c.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }));
    console.log('  positions', JSON.stringify(pos));
    const info = await p.evaluate(() => {
      const cards = [...document.querySelectorAll('#marketplace-root .adm-card')];
      const find = (n) => cards.find((c) => (c.innerText.split(String.fromCharCode(10))[0] || '').trim() === n);
      const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
      const out = {};
      for (const n of ['Advanced Studio', 'Graphs']) {
        const c = find(n); if (!c) continue;
        const trust = [...c.querySelectorAll('span,div')].find((e) => e.children.length === 0 && /trust|sandbox|confiance|vertrouw|confianza/i.test(e.textContent));
        const btn = c.querySelector('button');
        out[n] = { card: box(c), trust: trust ? box(trust) : null, trustText: trust ? trust.textContent.trim() : '', btn: btn ? box(btn) : null, btnText: btn ? btn.innerText.trim() : '', meta: (c.innerText.split(String.fromCharCode(10))[2] || '').trim() };
      }
      return out;
    });
    console.log('  ', JSON.stringify(info).slice(0, 400));
    const A = info['Advanced Studio'], G = info['Graphs'];
    await shoot(p, 'ADM-09', lang, out('tab-marketplace.png'), [
      { box: A.card, n: 1, side: 'tl', text: 'Advanced Studio / ' + A.meta },
      { box: G.card, n: 2, side: 'tl', text: 'Graphs / ' + G.meta },
      { box: A.trust, n: 3, side: 'left', pad: 2, text: A.trustText },
      { box: A.btn, n: 4, side: 'bottom', text: A.btnText + ' (Graphs: ' + G.btnText + ')' } ], { clip: { ...CL, y: 0, height: 1700 } });
    await p.context().close();
  }
  if (only.includes('12')) {
    const p = await S.newPage(b, { lang, height: 950 });
    await S.adminLogin(p, { hash: '#updates' });
    await S.until(() => p.evaluate(() => !document.querySelector('#updates-root .spinner') && document.querySelector('#update-body')?.innerText.trim().length > 5), { timeout: 90000, what: 'update check' });
    await S.sleep(3000);
    await shoot(p, 'ADM-12', lang, out('tab-updates.png'), [
      { sel: '#updates-root .adm-btn:has(.lucide-refresh-cw)', n: 1, side: 'left' }, { sel: '.adm-vchips', n: 2, side: 'left', dx: -10 }, { sel: '#update-body', n: 3, side: 'left', dx: -10 },
      { sel: '#plugin-updates-body', n: 4, side: 'left', dx: -10 }, { sel: '#pipeline-pack-body', n: 5, side: 'left', dx: -10 } ], { clip: { ...CL, height: 720 } });
    await p.context().close();
  }
}
await b.close();
