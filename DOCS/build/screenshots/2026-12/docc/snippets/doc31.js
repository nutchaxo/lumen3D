await moveWinTo(logT, 760, 112);
await moveWinTo(errTitle, 748, 470);
await S.sleep(300);
const rl = await winRect(logT), re = await winRect(errTitle);
const sel = (pred)=>p.evaluate((pred)=>{ const w=[...document.querySelectorAll('.ij-window')].find(e=>e.querySelector('.ij-window-title').textContent.trim().replace('×','').startsWith(pred)); const q=(s)=>{const e=w.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width,height:b.height};}; return {text:q('.ij-mac-error-text, pre, textarea, .ij-mac-out'), btn:q('button'), html:w.innerHTML.slice(0,400)}; }, pred);
const se = await sel(errTitle), sl = await sel(logT);
return {rl, re, se, sl};
