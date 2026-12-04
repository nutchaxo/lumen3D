import { S, outDir, LANGS } from './common.mjs';
const b = await S.launch();
for (const lang of LANGS) {
  const p = await S.newPage(b, { lang });
  await S.openViewer(p, '3d/F6TEST-E85');
  const T = (pid) => `[data-plugin-id="${pid}"]`;
  const lab = lang === 'fr' ? {} : {};
  const targets = [
    { sel: '[data-tool="navigate"]', n: 1, side: 'bottom' },
    { sel: '[data-tool="slice"]', n: 2, side: 'bottom' },
    { sel: '[data-tool="measure"]', n: 3, side: 'bottom' },
    { sel: T('graphs'), n: 4, side: 'bottom' },
    { sel: T('download-center'), n: 5, side: 'bottom' },
    { sel: T('screenshot-sandboxed'), n: 6, side: 'bottom' },
    { sel: T('screenshot'), n: 7, side: 'bottom' },
    { sel: T('toggle-grid'), n: 8, side: 'bottom' },
    { sel: T('toggle-axes'), n: 9, side: 'bottom' },
    { sel: T('orientation-axes'), n: 10, side: 'bottom' },
    { sel: T('toggle-volume'), n: 11, side: 'bottom' },
    { sel: T('chunk-debug'), n: 12, side: 'bottom' },
    { sel: T('presentation-mode'), n: 13, side: 'bottom' },
    { sel: T('decompose-channels'), n: 14, side: 'bottom' },
    { sel: T('zstack-browser'), n: 15, side: 'bottom' },
    { sel: 'header button[title="Help and methods"], header [aria-label="Help and methods"]', n: 16, side: 'bottom' },
    { sel: '#theme-toggle', n: 18, side: 'bottom', dy: -12, dx: 4 },
    { sel: '#btn-center-sample', n: 19, side: 'left', dy: 8 },
    { sel: '#btn-reset-view', n: 20, side: 'left' },
    { sel: '#btn-export-view', n: 21, side: 'left' },
    { sel: '#btn-reset-workspace', n: 22, side: 'left' },
    { sel: '#channel-container', n: 23, side: 'tr', pad: 6 },
  ];
  // help + colorblind by position (no ids)
  const hb = await p.evaluate(() => [...document.querySelectorAll('button, a')].filter(e => e.offsetParent && e.getBoundingClientRect().y < 60 && e.getBoundingClientRect().x > 1400 && e.id !== 'theme-toggle').map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, t: e.title || e.getAttribute('aria-label') }; }));
  console.log(lang, JSON.stringify(hb));
  const t2 = targets.filter(t => !t.sel.startsWith('header button'));
  t2.push({ box: hb[0], n: 16, side: 'bottom' }, { box: hb[1], n: 17, side: 'bottom' });
  await S.capture(p, `${outDir(lang, 'ch12')}/barre-outils.png`, { targets: t2 });
  await p.context().close();
}
await b.close();
