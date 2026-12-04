// pasted at the top of each snippet by mk.sh
const L = globalThis.LANG || 'en';
const O = 'D:/Coding/WebPlatform/DOCS/documentation/' + (L==='en'?'img-en':'img') + '/ch13b/';
const winRect = (pred)=>p.evaluate((pred)=>{ const w=[...document.querySelectorAll('.ij-window')].find(e=>e.querySelector('.ij-window-title').textContent.trim().replace('×','').startsWith(pred)); if(!w) return null; const b=w.getBoundingClientRect(); const t=w.querySelector('.ij-window-title').getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width,height:b.height,tx:t.x,ty:t.y}; }, pred);
const winClose = (pred)=>p.evaluate((pred)=>{ const w=[...document.querySelectorAll('.ij-window')].find(e=>e.querySelector('.ij-window-title').textContent.trim().replace('×','').startsWith(pred)); w && w.querySelector('.ij-window-close').click(); return !!w; }, pred);
const dragWin = async (pred, dx, dy)=>{ const r = await winRect(pred); await p.mouse.move(r.tx+40, r.ty+8); await p.mouse.down(); await p.mouse.move(r.tx+40+dx, r.ty+8+dy, {steps:8}); await p.mouse.up(); await S.sleep(200); };
const menuOpen = async (top, subIdx, itemIdx)=>{ // top = index of menu title; subIdx = index in the first level (-1 none); itemIdx = index in sub level
  if (await p.locator('.ij-menu-item:visible').count()) { await p.keyboard.press('Escape'); await S.sleep(300); }
  if (await p.locator('.ij-menu-item:visible').count()) { await p.locator('.ij-menu-title').nth(top).click(); await S.sleep(300); }
  await p.locator('.ij-menu-title').nth(top).click(); await S.sleep(300);
  if (subIdx >= 0) { await p.locator('.ij-menu-item').nth(subIdx).hover(); await S.sleep(350); }
  await p.locator('.ij-menu-item').nth(itemIdx).click(); await S.sleep(500); };
const MENU_PLUGINS = 5;
const moveWinTo = async (pred, x, y)=>{ const r = await winRect(pred); await dragWin(pred, x - r.x, y - r.y); };
const fr = L==='fr';
const errTitle = fr ? 'Erreur de macro' : 'Macro Error';
const logT = fr ? 'Journal' : 'Log';
const edT = fr ? 'Éditeur de macro' : 'Macro Editor';
const recT = fr ? 'Enregistreur' : 'Recorder';
const batT = fr ? 'Traitement par lot' : 'Batch Process';
const thrRx = /Threshold|Seuil/i;
const textBox = (pred, css)=>p.evaluate(([pred,css])=>{ const w=[...document.querySelectorAll('.ij-window')].find(e=>e.querySelector('.ij-window-title').textContent.trim().replace('×','').startsWith(pred)); const t=w.querySelector(css); const r=document.createRange(); r.selectNodeContents(t); const b=r.getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width,height:b.height}; }, [pred,css]);
const btnBox = (pred, css)=>p.evaluate(([pred,css])=>{ const w=[...document.querySelectorAll('.ij-window')].find(e=>e.querySelector('.ij-window-title').textContent.trim().replace('×','').startsWith(pred)); const t=w.querySelector(css); const b=t.getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width,height:b.height}; }, [pred,css]);
