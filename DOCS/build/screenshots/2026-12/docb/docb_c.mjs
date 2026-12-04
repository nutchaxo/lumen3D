// DOC-27 reprendre, DOC-24 canaux-separes, DOC-23 bibliotheque (F6TEST session) — parts selectable: node docb_c.mjs <lang> <27|24|23|all>
import { S, loadLang, waitImage, toZProjectDialog, mk, dialogBtn, bx, union, closeAll, dragWin, out, TMP } from './common.mjs';
const lang = process.argv[2] || 'en';
const only = process.argv[3] || 'all';
const T = loadLang(lang);
const M = (p, k, o) => mk(T)(p, k, o);
const b = await S.launch();
const want = (k) => only === 'all' || only === k;

async function openFigure(p, { proj = 'proj.max', separate = false } = {}) {
  const dlg = await toZProjectDialog(p, '3d/F6TEST-E85');
  const sels = dlg.locator('select');
  await sels.nth(0).selectOption({ label: T(proj) });
  await sels.nth(1).selectOption({ index: 2 });
  if (separate) await dlg.locator('input[type=checkbox]').first().check();
  await dialogBtn(p, /^OK$/).click();
  await waitImage(p);
}

// ---- DOC-27 : reopen the same figure after an edit -> "Resume your work?"
if (want('27')) {
  const p = await S.newPage(b, { lang });
  await openFigure(p);
  await M(p, ['menu.Process', 'menu.Filters', 'cmd.filterGaussian']);
  await S.sleep(1200);
  await dialogBtn(p, /^OK$/).click();
  await S.sleep(8000);
  const ctx = p.context();
  await p.close();
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));
  await S.openViewer(p2, '3d/F6TEST-E85');
  await p2.evaluate(() => ViewerApp._applyZstackState({ active: true }));
  await S.sleep(1500);
  await p2.evaluate(() => ViewerApp.openStudio());
  await p2.waitForSelector('#studio-mode-switch:not(.hidden) button', { timeout: 60000 });
  const buttons = p2.locator('#studio-mode-switch button');
  await S.until(async () => (await buttons.nth(1).isEnabled()), { timeout: 60000, what: 'adv' });
  await buttons.nth(1).click();
  const head = p2.getByText(T('resume.title'), { exact: true });
  await head.waitFor({ state: 'visible', timeout: 60000 });
  await S.sleep(1000);
  const card = head.locator('xpath=..');
  const cb = await bx(card);
  const bResume = await bx(card.getByRole('button', { name: T('resume.resume'), exact: true }));
  const bStart = await bx(card.getByRole('button', { name: T('resume.fresh'), exact: true }));
  await S.capture(p2, out(lang, 'reprendre.png'), {
    clip: { x: Math.max(0, cb.x - 130), y: Math.max(0, cb.y - 60), width: cb.width + 260, height: cb.height + 120 },
    targets: [
      { box: bResume, n: 1, side: 'right', pad: 3, dx: -40 },
      { box: bStart, n: 2, side: 'right', pad: 3, dx: -40 },
    ] });
  await p2.context().close();
}

// ---- DOC-24 : Process channels separately -> composite + 3 channel views, a tab being dragged, the dock
if (want('24')) {
  const p = await S.newPage(b, { lang });
  await openFigure(p, { separate: true });
  await S.sleep(2500);
  await p.locator('.ij-tab').nth(3).locator('.ij-tab-min').click();
  await S.sleep(1200);
  const groups = p.locator('.ij-group');
  const g0 = await bx(groups.nth(0)), g2 = await bx(groups.nth(2));
  const t = await p.locator('.ij-tab').nth(2).boundingBox();
  await p.mouse.move(t.x + 30, t.y + 10);
  await p.mouse.down();
  await p.mouse.move(t.x + 60, t.y + 60, { steps: 6 });
  await p.mouse.move(830, 300, { steps: 10 });
  await S.sleep(500);
  await p.mouse.move(822, 310, { steps: 4 });
  await S.sleep(800);
  const dz = await bx(p.locator('.ij-dropzone'));
  const dock = await bx(p.locator('.ij-dock'));
  const g1 = await bx(groups.nth(1));
  console.log(JSON.stringify({ g0, g1, g2, dz, dock }));
  await S.capture(p, out(lang, 'canaux-separes.png'), { targets: [
    { box: { x: g0.x, y: g0.y, width: g0.width, height: g0.height }, n: 1, side: 'bottom', pad: -3, dy: -80, dx: 0 },
    { box: g2, n: 2, side: 'bottom', pad: -3, dy: -80 },
    { box: dz, n: 3, side: 'inside', pad: 0, noBox: true, dy: 120 },
    { box: dock, n: 4, side: 'top', pad: 2, dx: 500 },
  ] });
  await p.mouse.up();
  await p.context().close();
}

// ---- DOC-23 : File > Open from Library, the live demo selected
if (want('23')) {
  const p = await S.newPage(b, { lang });
  await openFigure(p);
  await M(p, ['menu.File', 'cmd.fileOpenLibrary']);
  await S.sleep(2500);
  const win = p.locator('.ij-window').first();
  await p.locator('.ij-card', { hasText: 'Demo-Lumen3D' }).first().click();
  await S.until(async () => (await p.locator('.ij-badge', { hasText: T('dlg.lib.tiffBadge') }).count()) > 0, { timeout: 40000, what: 'TIFF badge' });
  await S.sleep(2500);
  console.log(await win.innerText());
  const search = await bx(win.locator('input[type=search], input.ij-search').first());
  const chipsParent = win.locator('button').filter({ hasText: /^3D$/ }).first().locator('xpath=..');
  const chips = await bx(chipsParent);
  const liveCard = p.locator('.ij-card', { hasText: 'Demo-Lumen3D' }).first();
  const tiffBadge = await bx(liveCard.locator('.ij-badge'));
  const onScreenBadge = await bx(p.locator('.ij-badge', { hasText: T('dlg.lib.onScreen') }).first());
  const radios = await bx(win.locator('.ij-radio-group').first());
  const result = await bx(win.locator('.ij-note', { hasText: /^(Result|Résultat)/ }).first());
  const openBtn = await bx(win.locator('button.ij-btn--primary').first());
  console.log(JSON.stringify({ search, chips, tiffBadge, onScreenBadge, radios, result, openBtn }));
  await S.capture(p, out(lang, 'bibliotheque.png'), { targets: [
    { box: search, n: 1, side: 'right', pad: 3, dx: -20 },
    { box: chips, n: 2, side: 'right', pad: 3, dx: -10 },
    { box: tiffBadge, n: 3, side: 'right', pad: 3 },
    { box: onScreenBadge, n: 4, side: 'right', pad: 3 },
    { box: radios, n: 5, side: 'right', pad: 3 },
    { box: result, n: 6, side: 'right', pad: 3 },
    { box: openBtn, n: 7, side: 'right', pad: 3 },
  ] });
  await p.context().close();
}
await b.close();
