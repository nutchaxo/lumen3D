const W = await winRect(recT);
const bx = async (sel,nth=0)=>p.locator(sel).nth(nth).boundingBox();
const rec = await bx('.ij-mac-rec-label', 0), sel_ = await bx('.ij-mac-rec-mode');
const recBox = {x:rec.x, y:Math.min(rec.y, sel_.y), width: sel_.x+sel_.width-rec.x, height: Math.max(rec.height, sel_.height)};
const ta = await bx('.ij-mac-rec-text');
const create = await bx('.ij-mac-rec-btn', 0);
const texts = await p.evaluate(()=>({ta:document.querySelector('.ij-mac-rec-text').value, labels:[...document.querySelectorAll('.ij-mac-rec-label,.ij-mac-rec-btn,.ij-mac-rec-mode option')].map(e=>e.textContent.trim())}));
await S.capture(p, O+'enregistreur.png', { clip:{x:Math.max(0,W.x-60),y:W.y-20,width:W.width+100,height:W.height+40}, targets:[
  { box:recBox, n:1, side:'left', pad:3 },
  { box:{x:ta.x+4,y:ta.y+4,width:ta.width-8,height:60}, n:2, side:'right', pad:2, dx:-40, dy:10 },
  { box:create, n:3, side:'bottom', pad:3, dy:-2 } ] });
return texts;
