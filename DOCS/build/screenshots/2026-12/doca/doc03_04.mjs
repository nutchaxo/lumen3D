import { S, outDir, LANGS } from './common.mjs';
const LIVE = 'live/Demo-Lumen3D-E85-Em1-30min-2ch-4tp';
const b = await S.launch();
async function gotoFrame(p, n) {
  await p.locator('#timeline-scrubber-track').focus();
  await p.keyboard.press('Home');
  await S.sleep(500);
  for (let i = 0; i < n; i++) { await p.keyboard.press('ArrowRight'); await S.sleep(700); }
  await S.until(() => p.evaluate((n) => /^0*(\d+)\s*\/\s*\d+/.exec(document.getElementById('timeline-time-display').textContent)?.[1] == n, n), { what: 'frame ' + n, timeout: 60000 });
  await S.waitVolumeRendered(p);
  await S.until(() => p.evaluate(() => /(\d)\/\1/.test(document.getElementById('buffer-status')?.textContent || '')), { what: 'buffer full', timeout: 90000 });
}
for (const lang of LANGS) {
  // DOC-03
  let p = await S.newPage(b, { lang });
  await S.openViewer(p, LIVE);
  await gotoFrame(p, 2);
  await p.click('#btn-hamburger');
  await S.sleep(800);
  const menu = await p.evaluate(() => { const e = [...document.querySelectorAll('*')].filter(e => e.offsetParent && /menu|popover|dropdown/i.test(e.className + e.id) && e.getBoundingClientRect().x > 1100 && e.getBoundingClientRect().width > 200 && e.getBoundingClientRect().height > 200)[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, id: e.id, cls: e.className }; });
  console.log('menu', JSON.stringify(menu));
  const play = await p.locator('#timeline-btn-play').boundingBox();
  const spd = await p.locator('#timeline-btn-speed').boundingBox();
  const playspeed = { x: play.x, y: play.y, width: spd.x + spd.width - play.x, height: play.height };
  await S.capture(p, `${outDir(lang, 'ch03')}/viewer-live.png`, { targets: [
    { box: menu, n: 1, side: 'left', pad: 2 },
    { sel: '#layer-item-tracking', n: 2, side: 'right' },
    { box: playspeed, n: 3, side: 'top' },
    { sel: '#timeline-time-display', n: 4, side: 'top' },
    { sel: '#timeline-scrubber-track', n: 5, side: 'top', dx: -300 },
  ] });
  await p.context().close();
  // DOC-04
  p = await S.newPage(b, { lang, height: 900 });
  await S.openViewer(p, LIVE);
  await gotoFrame(p, 1);
  await p.evaluate(() => document.getElementById('layer-item-tracking').scrollIntoView({ block: 'start' }));
  await S.sleep(800);
  const bs = await p.locator('#buffer-status').boundingBox();
  const li = await p.locator('#layer-item-tracking').boundingBox();
  console.log('buffer y', bs.y, 'layer y', li.y);
  await S.annotate(p, [
    { sel: '#timeline-btn-play', n: 1, side: 'top' },
    { sel: '#timeline-btn-speed', n: 2, side: 'top' },
    { sel: '#timeline-time-display', n: 3, side: 'top' },
    { sel: '#timeline-scrubber-track', n: 4, side: 'top', dx: -300 },
    { sel: '#layer-item-tracking', n: 5, side: 'right' },
    { sel: '#buffer-status', n: 6, side: 'right', pad: 3 },
  ]);
  await p.screenshot({ path: `${outDir(lang, 'ch12')}/timeline-c.png`, clip: { x: 0, y: 58, width: 1600, height: 842 } });
  await S.clearCallouts(p);
  await p.context().close();
}
await b.close();
