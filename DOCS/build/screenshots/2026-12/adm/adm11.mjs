// ADM-11 updates-stale-code (instance copy with _CODE_VERSION = 1.95.0; only the Python remedy exists on this server)
import { S, LANGS, OUTDIR, shoot } from './common.mjs';
const b = await S.launch();
for (const lang of LANGS) {
  console.log('ADM-11', lang);
  const p = await S.newPage(b, { lang, height: 950 });
  await S.adminLogin(p, { hash: '#updates' });
  await S.until(() => p.evaluate(() => !!document.querySelector('#stale-code-card') && !!document.querySelector('#btn-stale-recheck')), { timeout: 60000, what: 'stale banner' });
  await S.sleep(4000);
  const kids = await p.evaluate(() => [...document.querySelector('#stale-code-card').querySelectorAll('*')].filter((e) => !e.querySelector('*') || e.tagName === 'BUTTON').map((e) => { const r = e.getBoundingClientRect(); return e.tagName + '.' + e.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + e.textContent.trim().slice(0, 40); }));
  console.log(kids.join('\n'));
  const boxes = await p.evaluate(() => {
    const card = document.querySelector('#stale-code-card');
    const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const leaves = [...card.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.tagName !== 'svg' && e.textContent.trim().length > 3 && e.tagName !== 'BUTTON' && !e.closest('button'));
    return { leaves: leaves.map((e) => ({ box: box(e), text: e.textContent.trim().replace(/\s+/g, ' ') })), btn: box(document.querySelector('#btn-stale-recheck')), btnText: document.querySelector('#btn-stale-recheck').innerText.trim(), card: box(card) };
  });
  const [t1, t2, t3] = boxes.leaves;
  await shoot(p, 'ADM-11', lang, `${OUTDIR[lang]}/updates-stale-code.png`, [
    { box: t1.box, n: 1, side: 'left', text: t1.text }, { box: t2.box, n: 2, side: 'tr', text: t2.text },
    { box: t3.box, n: 3, side: 'tr', text: t3.text }, { box: boxes.btn, n: 4, side: 'right', text: boxes.btnText } ], { clip: { x: 248, y: 0, width: 1352, height: 560 } });
  await p.context().close();
}
await b.close();
