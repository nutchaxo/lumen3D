const WB = await winRect(batT);
const bx = (sel,nth=0)=>p.locator(sel).nth(nth).boundingBox();
const rows = await p.locator('.ij-mac-batch-row').all();
const r0 = await rows[0].boundingBox(), r1 = await rows[1].boundingBox();
const fmt = await bx('.ij-mac-batch-field',0), add = await bx('.ij-mac-batch-field',1);
const code = await bx('.ij-mac-batch-code');
const test = await bx('.ij-mac-batch .ij-mac-toolbar button',0);
const proc = await p.locator('.ij-mac-batch-end button').first().boundingBox();
const labels = await p.evaluate(()=>[...document.querySelectorAll('.ij-mac-batch button, .ij-mac-batch label span')].map(e=>e.textContent.trim()));
await S.capture(p, O+'traitement-lot.png', { clip:{x:Math.max(0,WB.x-70),y:WB.y-14,width:WB.width+110,height:WB.height+34}, targets:[
  { box:{x:r0.x,y:r0.y,width:r0.width,height:r1.y+r1.height-r0.y}, n:1, side:'left', pad:3 },
  { box:fmt, n:2, side:'left', pad:2 },
  { box:add, n:3, side:'right', pad:2 },
  { box:{x:code.x,y:code.y,width:code.width,height:60}, n:4, side:'tr', pad:2, dx:-30, dy:12 },
  { box:test, n:5, side:'bottom', pad:2, dy:-2 },
  { box:proc, n:6, side:'left', pad:2 },
] });
return labels;
