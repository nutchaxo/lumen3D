const title = L==='fr' ? 'Plugins' : 'Plugins';
if (!(await p.locator('.ij-menu-item').first().isVisible().catch(()=>false))) { await p.locator('.ij-menu-title', {hasText:'Plugins'}).click(); await S.sleep(400); }
await p.locator('.ij-menu-item.has-children').first().hover();
await S.sleep(500);
const items = await p.evaluate(()=>[...document.querySelectorAll('.ij-menu-item')].filter(e=>e.offsetParent).map(e=>e.textContent.trim()));
const row = (i)=>({ sel: '.ij-menu-item:visible', nth: i });
const loc = p.locator('.ij-menu-item');
const find = async (txt)=>{ const all = await loc.all(); for (const l of all){ if(await l.isVisible() && (await l.innerText()).trim().replace(/\s+/g,' ').startsWith(txt)) return await l.boundingBox(); } return null; };
const labels = await p.evaluate(()=>[...document.querySelectorAll('.ij-menu-item')].filter(e=>e.offsetParent).slice(6).map(e=>e.innerText.trim()));
const bx = {};
for (const t of labels) bx[t] = await find(t.split('\n')[0]);
const names = labels.map(x=>x.split('\n')[0]);
const [install, run, runcode, edit, startup, record] = names;
const u = (a,b)=>({x:a.x,y:a.y,width:a.width,height:(b.y+b.height)-a.y});
const targets = [
  { box: bx[labels[0]], n:1, side:'right', pad:1 },
  { box: u(bx[labels[1]], bx[labels[2]]), n:2, side:'right', pad:1 },
  { box: bx[labels[3]], n:3, side:'right', pad:1 },
  { box: bx[labels[5]], n:5, side:'right', pad:1 },
  { box: bx[labels[4]], n:4, side:'right', pad:1 },
];
await S.capture(p, O+'menu-macros.png', { clip:{x:0,y:0,width:1000,height:330}, targets });
await p.keyboard.press('Escape');
return names;
