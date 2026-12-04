// DOC-17 vue-avancee, DOC-18 (left half, F6TEST), DOC-20 seuil, DOC-22 coloc, DOC-21 resultats-roi  — F6TEST, Max Intensity, 512
import { S, loadLang, waitImage, toZProjectDialog, mk, dialogBtn, bx, union, winByTitle, closeAll, dragWin, dialogClip, out, TMP } from './common.mjs';
const lang = process.argv[2] || 'en';
const only = (process.argv[3] || 'all');
const T = loadLang(lang);
const M = (p, k, o) => mk(T)(p, k, o);
const b = await S.launch();
const p = await S.newPage(b, { lang });
const dlg = await toZProjectDialog(p, '3d/F6TEST-E85');
const sels = dlg.locator('select');
await sels.nth(0).selectOption({ label: T('proj.max') });
await sels.nth(1).selectOption({ index: 2 });
await S.sleep(500);
// ---- DOC-18 left: the Z Project dialog on the figure (no TIFF for this dataset)
{
  const fields = dlg.locator('.ij-field');
  const f0 = await bx(fields.nth(0)), f1 = await bx(fields.nth(1));
  const targets = [
    { box: union(f0, f1), n: 1, side: 'left', pad: 3 },
    { box: await bx(sels.nth(0)), n: 2, side: 'right', pad: 3 },
    { box: await bx(sels.nth(1)), n: 3, side: 'right', pad: 3 },
    { box: await bx(dlg.locator('input[type=checkbox]').first().locator('xpath=ancestor::div[contains(@class,"ij-field")][1]')), n: 5, side: 'right', pad: 3, dx: -34 },
  ];
  await S.capture(p, `${TMP}/zp-left-${lang}.png`, { clip: await dialogClip(p, 70), targets });
}
await dialogBtn(p, /^OK$/).click();
await waitImage(p);

// ---- DOC-17 : Brightness/Contrast open
if (only === 'all' || only === '17') {
  await M(p, ['menu.Image', 'menu.Adjust', 'cmd.adjustBC']);
  await S.sleep(1500);
  const bc = winByTitle(p, /./);
  await dragWin(p, bc, 1150, 100);
  await p.mouse.move(800, 520); await S.sleep(700);
  const titlesB = []; for (const t of await p.locator('.ij-menu-title').all()) { const q = await t.boundingBox(); if (q) titlesB.push(q); }
  const toolsB = []; for (const t of await p.locator('.ij-toolbar button').all()) { const q = await t.boundingBox(); if (q && q.width > 0) toolsB.push(q); }
  const sb = await bx(p.locator('.ij-statusbar')), cb = await bx(p.locator('.ij-channel-bar'));
  const targets = [
    { box: union(...titlesB), n: 1, side: 'right', pad: 2 },
    { box: union(...toolsB), n: 2, side: 'right', pad: 2 },
    { box: await bx(p.locator('.ij-tabs')), n: 3, side: 'right', pad: 2, dx: -1250 },
    { box: { x: cb.x, y: cb.y, width: 520, height: cb.height }, n: 4, side: 'right', pad: 2 },
    { box: { x: sb.x, y: sb.y, width: 520, height: sb.height }, n: 5, side: 'right', pad: 0 },
    { box: await bx(bc), n: 6, side: 'right', pad: 3 },
  ];
  await S.capture(p, out(lang, 'vue-avancee.png'), { targets });
  await closeAll(p);
}

// ---- DOC-20 : Threshold window
if (only === 'all' || only === '20') {
  await M(p, ['menu.Image', 'menu.Adjust', 'cmd.adjustThreshold']);
  await S.sleep(2000);
  const w = winByTitle(p, /./);
  const imgBox = await bx(p.locator('canvas.ij-view-canvas'));
  const ranges = w.locator('input[type=range]');
  const r0 = await bx(ranges.nth(0)), r1 = await bx(ranges.nth(1));
    const targets = [
    { box: await bx(w.locator('select').first()), n: 1, side: 'right', pad: 3, dx: 170 },
    { box: union(r0, r1), n: 2, side: 'right', pad: 4 },
    { box: (() => { const c = imgBox; return { x: c.x + c.width / 2 - 256, y: c.y + c.height / 2 - 256, width: 512, height: 512 }; })(), n: 3, side: 'inside', pad: 0, dx: 200, dy: 200 },
    { box: await bx(w.locator('button.ij-btn--primary').first()), n: 4, side: 'bottom', pad: 3, dy: 6 },
  ];
  console.log(JSON.stringify(targets.map((t) => t.box)));
  await S.capture(p, out(lang, 'seuil.png'), { targets });
  await closeAll(p);
  await S.sleep(500);
}

// ---- DOC-22 : Colocalization, channels 2 and 3 (GFP x Pecam1), Costes
if (['all','2x','22'].includes(only)) {
  await M(p, ['menu.Analyze', 'cmd.analyzeColocalization']);
  await S.sleep(800);
  const d = p.locator('.ij-dialog').first();
  await d.locator('select[name=ch1]').selectOption('1');
  await d.locator('select[name=ch2]').selectOption('2');
  await d.locator('input[type=radio][value=costes]').check();
  await dialogBtn(p, /^OK$/).click();
  await S.until(async () => (await p.locator('.ij-window').count()) >= 2 && /Costes/.test(await p.locator('.ij-window').first().innerText()), { timeout: 60000, what: 'coloc windows' });
  await S.sleep(1500);
  const wt = winByTitle(p, new RegExp(T('res.colocTable', { a: '', b: '' }).split(':')[0] + ':'));
  const wh = winByTitle(p, new RegExp(T('res.colocPlot', { a: '', b: '' }).split(':')[0] + ':'));
  await dragWin(p, wh, 0, 300);
  await wt.evaluate((w) => { for (const e of w.querySelectorAll('*')) if (e.scrollWidth > e.clientWidth + 20 && getComputedStyle(e).overflowX !== 'visible') e.scrollLeft = e.scrollWidth; });
  await S.sleep(500);
  await p.screenshot({ path: `${TMP}/coloc-raw-${lang}.png` });
  console.log(await wt.evaluate((w) => w.innerHTML.replace(/ +/g, ' ').slice(0, 1500)));
  const th = (re) => wt.locator('th, .ij-th, [role=columnheader]').filter({ hasText: re }).first();
  const bxs = [];
  for (const name of ['T1', 'T2', 'THRESHOLDS']) { try { const q = await th(new RegExp('^' + name + '$', 'i')).boundingBox({ timeout: 2000 }); if (q) bxs.push(q); } catch (e) { console.log('no th', name); } }
  const plot = await bx(wh.locator('canvas.ij-plot'));
  const tableBox = await bx(wt.locator('.ij-table-wrap').first());
  console.log(JSON.stringify({ bxs, plot, tableBox }));
  await S.capture(p, out(lang, 'coloc.png'), { targets: [
    { box: tableBox, n: 1, side: 'bottom', pad: 3, dx: -300 },
    { box: plot, n: 2, side: 'right', pad: 3 },
    ...(bxs.length ? [{ box: { x: Math.min(...bxs.map((q) => q.x)), y: tableBox.y, width: Math.max(...bxs.map((q) => q.x + q.width)) - Math.min(...bxs.map((q) => q.x)), height: tableBox.height }, n: 3, side: 'bottom', pad: 3 }] : []),
  ] });
}

// ---- DOC-21 : three ovals in the ROI Manager, Multi Measure -> Results
if (['all', '2x', '21'].includes(only)) {
  await closeAll(p);
  await M(p, ['menu.Analyze', 'menu.Tools', 'cmd.toolsRoiManager']);
  await S.sleep(800);
  await p.locator('.ij-toolbar button').nth(1).click();
  const ib = await bx(p.locator('canvas.ij-view-canvas'));
  const cx = ib.x + ib.width / 2, cy = ib.y + ib.height / 2;
  const drag = async (x0, y0, x1, y1) => { await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await p.mouse.move(x1, y1, { steps: 4 }); await p.mouse.up(); await S.sleep(500); };
  const rm = winByTitle(p, /./);
  for (const [dx0, dy0, dx1, dy1] of [[-80, -170, 20, -90], [-120, 20, -10, 110], [60, -20, 150, 70]]) {
    await drag(cx + dx0, cy + dy0, cx + dx1, cy + dy1);
    await rm.locator('button', { hasText: T('roi.add') }).first().click(); await S.sleep(400);
  }
  await rm.locator('label', { hasText: T('roi.showAll') }).first().click();
  await rm.locator('label', { hasText: T('roi.labels') }).first().click().catch(() => {});
  await rm.locator('button', { hasText: /»/ }).first().click();
  await S.sleep(500);
  await p.locator('.ij-menu-item', { hasText: T('roi.multiMeasure') }).first().click();
  await S.sleep(1200);
  await dialogBtn(p, /^OK$/).click();
  await S.sleep(2500);
  const wins = p.locator('.ij-window');
  const nW = await wins.count();
  const titles = []; for (let i = 0; i < nW; i++) titles.push(await wins.nth(i).locator('.ij-window-title').innerText());
  console.log(JSON.stringify(titles));
  const resW = wins.nth(nW - 1);
  const rb0 = await bx(resW); await dragWin(p, resW, 250, Math.min(560, 920 - rb0.y - rb0.height));
  await p.mouse.move(1500, 800);
  await S.sleep(600);
  await p.screenshot({ path: TMP + '/roi-raw-' + lang + '.png' });
  console.log(await resW.locator('.ij-window-content').innerText());
  const wrap = await bx(resW.locator('.ij-table-wrap'));
  const ths = resW.locator('th');
  const nth = await ths.count();
  const hb = {}; for (let i = 0; i < nth; i++) hb[(await ths.nth(i).innerText()).trim()] = await ths.nth(i).boundingBox();
  console.log(JSON.stringify({ wrap, hb }));
  const rmB = await bx(rm);
  const sliceCh = [await ths.nth(0).boundingBox(), await ths.nth(1).boundingBox()].filter(Boolean);
  await S.capture(p, out(lang, 'resultats-roi.png'), { targets: [
    { box: rmB, n: 1, side: 'right', pad: 3 },
    { box: wrap, n: 2, side: 'right', pad: 3 },
    ...(sliceCh.length ? [{ box: union(...sliceCh.map((q) => ({ x: q.x, y: wrap.y, width: q.width, height: wrap.height }))), n: 3, side: 'left', pad: 2 }] : []),
  ] });
}
await p.screenshot({ path: `${TMP}/a-end-${lang}.png` });
await b.close();
