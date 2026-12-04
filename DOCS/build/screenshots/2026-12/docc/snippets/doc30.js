for (const n of [logT, errTitle]) await winClose(n);
await S.sleep(500);
// room for the callouts between the toolbar and the code (capture-only, removed right after)
await p.evaluate(()=>{ document.querySelector('.ij-mac-body').style.marginTop='34px'; });
await S.sleep(300);
const bb = (sel, nth=0)=>p.locator(sel).nth(nth).boundingBox();
const tb = await p.locator('.ij-mac-toolbar button').all();
const boxes = []; for (const b of tb) boxes.push(await b.boundingBox());
const labels = await p.evaluate(()=>[...document.querySelectorAll('.ij-mac-toolbar button')].map(b=>b.textContent.trim()));
const union = (a,b)=>({x:a.x,y:a.y,width:b.x+b.width-a.x,height:a.height});
const gut = await bb('.ij-mac-gutter-line.ij-mac-err');
const files = await bb('.ij-mac-files');
await S.capture(p, O+'editeur-macros.png', { clip:{x:0,y:60,width:720,height:600}, targets:[
  { box:boxes[0], n:1, side:'bottom', dy:-4 },
  { box:boxes[1], n:2, side:'bottom', dy:-4 },
  { box:boxes[2], n:3, side:'bottom', dy:-4 },
  { box:union(boxes[3],boxes[4]), n:4, side:'bottom', dy:-4 },
  { box:boxes[5], n:5, side:fr?'top':'bottom', dy:fr?2:-4 },
  { box:gut, n:6, side:'left', pad:2 },
  { box:files, n:7, side:'tr', pad:2, dx:-30 },
] });
await p.evaluate(()=>{ document.querySelector('.ij-mac-body').style.marginTop=''; });
return {labels, gut, files};
