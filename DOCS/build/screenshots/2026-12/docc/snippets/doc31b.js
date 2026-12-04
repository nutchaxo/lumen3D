const b1 = await textBox(errTitle, 'pre');
const b2 = await btnBox(errTitle, '.ij-mac-errwin button');
const b3 = await textBox(logT, 'pre');
await S.capture(p, O+'erreur-macro.png', { clip:{x:30,y:60,width:1280,height:690}, targets:[
  { box:b1, n:1, side:'left', pad:5 }, { box:b2, n:2, side:'left' }, { box:b3, n:3, side:'left', pad:5 } ] });
return [b1,b2,b3];
