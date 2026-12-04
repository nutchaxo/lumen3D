const act = await p.evaluate(()=>{ const a=document.activeElement; return a ? a.tagName+'|'+a.textContent.trim().slice(0,30) : null; });
const btns = await p.locator('.ij-mac-pause button').all();
const txt = await p.evaluate(()=>[...document.querySelectorAll('.ij-mac-pause button')].map(b=>b.textContent.trim()));
const msg = p.locator('.ij-mac-pause').first();
const mb = await msg.boundingBox();
const first = await btns[0].boundingBox(), second = await btns[1].boundingBox();
const tb = await p.evaluate(()=>{ const t=document.querySelector('.ij-mac-pause-text'); const r=document.createRange(); r.selectNodeContents(t); const b=r.getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width,height:b.height}; });
const targets = [
  { box: {x:tb.x,y:tb.y,width:mb.x+mb.width-12-tb.x,height:tb.height}, n:1, side:'tr', pad:3 },
  { box: first, n:2, side:'bottom', dy:-11 },
  { box: second, n:3, side:'bottom', dy:-11 },
];
await S.capture(p, O+'pause-demander.png', { clip:{x:30,y:60,width:680,height:580}, targets });
return {act, txt};
