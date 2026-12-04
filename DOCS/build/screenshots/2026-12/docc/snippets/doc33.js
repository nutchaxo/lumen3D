const r = (b)=>b;
const bx = (sel,nth=0)=>p.locator(sel).nth(nth).boundingBox();
const rows = await p.evaluate(()=>[...document.querySelectorAll('.ij-mac-batch-row, .ij-mac-batch-field')].map(e=>{const b=e.getBoundingClientRect(); return [e.className, Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)];}));
const win = await p.evaluate(()=>{ const w=document.querySelector('.ij-mac-batch').closest('.ij-window'); const b=w.getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width,height:b.height}; });
await p.screenshot({path: OUT+'b1.png'});
return {rows, win};
