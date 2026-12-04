const w = await winRect(edT);
const tw = fr ? 1220 : 860, th = fr ? 700 : 665;
const dW = Math.max(0, tw - w.width), dH = Math.max(0, th - w.height);
if (dW || dH) { await p.mouse.move(w.x+w.width-5, w.y+w.height-5); await p.mouse.down(); await p.mouse.move(w.x+w.width-5+dW, w.y+w.height-5+dH, {steps:8}); await p.mouse.up(); }
await S.sleep(1800);
const W = await winRect(edT);
const bx = (sel,nth=0)=>p.locator(sel).nth(nth).boundingBox();
const meta = await bx('.ij-mac-files-changes .ij-mac-files-meta');
const dl = await p.locator('.ij-mac-files-changes button').nth(0).boundingBox();
const disc = await p.locator('.ij-mac-files-changes .ij-btn--danger').boundingBox();
const links = await p.locator('.ij-mac-files-link').all(); const lb = []; for (const l of links) lb.push(await l.boundingBox());
const lastLink = lb[lb.length-1];
await S.capture(p, O+'firefox-resultats.png', { clip:{x:Math.max(0,W.x-30),y:W.y-10,width:W.width+60,height:W.height+20}, targets:[
  { box:meta, n:1, side:'bottom', pad:2, dy:0 },
  { box:dl, n:2, side:'bottom', pad:2, dy:0 },
  { box:disc, n:3, side:'bottom', pad:2, dy:0 },
] });
return {W, meta, dl, disc, n:lb.length};
