// ADM-10 wizard-5-plugins (run once per language on a server started without api/admin_credential.json)
import { S, LANGS, OUTDIR, shoot } from './common.mjs';
import fs from 'fs';
import crypto from 'crypto';
const lang = LANGS[0];
const pw = crypto.randomBytes(15).toString('base64url') + 'Aa1!';
fs.writeFileSync(`${S.DEMO}/secrets/demo-admin.txt`, `username=demoadmin\npassword=${pw}\n`);
const b = await S.launch();
const p = await S.newPage(b, { lang, width: 1400, height: 1300 });
await p.goto(`${S.BASE}/admpan.html`, { waitUntil: 'load' });
await p.waitForSelector('#setup-username', { state: 'visible', timeout: 30000 });
await p.fill('#setup-username', 'demoadmin'); await p.fill('#setup-password', pw); await p.fill('#setup-password2', pw);
await p.click('#setup-next'); await S.sleep(2500);
await p.click('#setup-next'); await S.sleep(1500);   // identity: kept as it is
await p.click('#setup-next'); await S.sleep(1500);   // theme
await p.click('#setup-next');                         // texts -> plugins
await S.until(() => p.evaluate(() => { const e = document.querySelector('#setup-plugins'); return !!e && e.innerText.trim().length > 20 && !e.querySelector('.spinner'); }), { timeout: 60000, what: 'plugin picker' }).catch((e) => console.log(String(e)));
await S.sleep(1500);
await p.evaluate(() => { document.querySelector('#setup-plugins').style.maxHeight = 'none'; });   // show the four groups at once
await S.sleep(800);
const card = await p.evaluate(() => { const r = document.querySelector('#setup-screen .adm-gate-card, #setup-screen > div > div, #setup-screen > div').getBoundingClientRect(); return { x: Math.max(0, r.x - 24), y: Math.max(0, r.y - 24), width: r.width + 48, height: r.height + 48 }; });
console.log('  card', JSON.stringify(card));
await shoot(p, 'ADM-10', lang, `${OUTDIR[lang]}/wizard-5-plugins.png`, [
  { sel: '#setup-plugins > div > div', n: 1, side: 'right', nth: 0, dx: -30 }, { sel: '#setup-plugins > div > div', n: 2, side: 'right', nth: 1, dx: -30 },
  { sel: '#setup-plugins > div > div', n: 3, side: 'right', nth: 2, dx: -30 }, { sel: '#setup-plugins > div > div', n: 4, side: 'right', nth: 3, dx: -30 },
  { sel: '.wiz-plugin', n: 5, side: 'left', nth: 0 }, { sel: '#setup-next', n: 6, side: 'right' } ], { clip: card });
await b.close();
