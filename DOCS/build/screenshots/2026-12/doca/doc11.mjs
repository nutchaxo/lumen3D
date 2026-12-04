import { S, outDir, LANGS } from './common.mjs';
import { openGraphs, panelBoxes } from './graphs-lib.mjs';
const b = await S.launch();
for (const lang of LANGS) {
  const p = await S.newPage(b, { lang });
  await S.openViewer(p, '3d/F6TEST-E85');
  await openGraphs(p);
  const bx = await panelBoxes(p);
  console.log(lang, JSON.stringify(bx));
  const [data, quick, xax, show] = bx.selects;
  await S.capture(p, `${outDir(lang, 'ch12')}/graphes-volume.png`, { targets: [
    { box: data, n: 1, side: 'tr' }, { box: quick, n: 2, side: 'tr' }, { box: xax, n: 3, side: 'tr' }, { box: show, n: 5, side: 'tr' },
    { box: bx.chips, n: 4, side: 'left', dx: -4 },
    { box: bx.cbs[0], n: 6, side: 'tl' },
    { box: bx.plot, n: 7, side: 'tr', pad: 0, dx: -30, dy: 24 },
    { box: { x: bx.hdr[1].x, y: bx.hdr[1].y, width: bx.hdr[2].x + bx.hdr[2].width - bx.hdr[1].x, height: bx.hdr[1].height }, n: 8, side: 'bottom' },
  ], clip: undefined });
  await p.context().close();
}
await b.close();
