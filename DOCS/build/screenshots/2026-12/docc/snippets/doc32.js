const thr = await p.evaluate(()=>{ const w=[...document.querySelectorAll('.ij-window')].filter(e=>/Threshold|Seuil/i.test(e.querySelector('.ij-window-title').textContent)); w.forEach(x=>x.querySelector('.ij-window-close').click()); return w.length; });
await S.sleep(600);
const recWin = await p.evaluate(()=>{ const w=[...document.querySelectorAll('.ij-window')].find(e=>e.querySelector('.ij-mac-rec, [class*=rec]')) ; return w? w.className : null; });
const q = await p.evaluate(()=>{ const out={}; const w=[...document.querySelectorAll('.ij-window')].find(e=>/Recorder|Enregistreur/i.test(e.querySelector('.ij-window-title').textContent)); const r=(e)=>{const b=e.getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width,height:b.height};}; out.win=r(w); out.html=w.querySelector('.ij-window-content').innerHTML.slice(0,1500); return out; });
return {thr, q};
