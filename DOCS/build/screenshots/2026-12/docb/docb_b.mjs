// DOC-19 pile, DOC-25 vues-orthogonales, DOC-28 traiter-pile — F6TEST, Stack (no projection), 512, 3 channels, 72 slices
import { S, dialogClip, loadLang, waitImage, toZProjectDialog, mk, dialogBtn, bx, union, winByTitle, closeAll, dragWin, out, TMP } from './common.mjs';
const lang = process.argv[2] || 'en';
const only = process.argv[3] || 'all';
const T = loadLang(lang);
const M = (p, k, o) => mk(T)(p, k, o);
const b = await S.launch();
const p = await S.newPage(b, { lang });
const dlg = await toZProjectDialog(p, '3d/F6TEST-E85');
const sels = dlg.locator('select');
await sels.nth(0).selectOption({ label: T('proj.stack') });
await sels.nth(1).selectOption({ index: 2 });
await dialogBtn(p, /^OK$/).click();
await waitImage(p);
// put the stack mid-way so the picture is not the first plane
const zs = p.locator('.ij-stack-bar input[type=range]').first();
await zs.focus();
await p.keyboard.press('Home');
for (let i = 0; i < 30; i++) await p.keyboard.press('ArrowRight');
await S.sleep(2500);
await p.mouse.move(790, 500);
await S.sleep(800);

if (['all', '19'].includes(only)) {
  const sub = await bx(p.locator('.ij-subtitle'));
  const cb = await bx(p.locator('.ij-channel-bar'));
  const sbar = await bx(p.locator('.ij-stack-bar'));
  const play = await bx(p.locator('.ij-stack-bar button').first());
  const st = await bx(p.locator('.ij-statusbar'));
  console.log(JSON.stringify({ sub, cb, sbar, play, st }));
  await S.capture(p, out(lang, 'pile.png'), { targets: [
    { box: { x: sub.x, y: sub.y, width: Math.min(sub.width, 420), height: sub.height }, n: 1, side: 'right', pad: 2 },
    { box: { x: cb.x, y: cb.y, width: 520, height: cb.height }, n: 2, side: 'right', pad: 2 },
    { box: sbar, n: 3, side: 'top', pad: 2, dx: 600 },
    { box: play, n: 4, side: 'right', pad: 2, dx: 4 },
    { box: { x: st.x, y: st.y, width: 520, height: st.height }, n: 5, side: 'right', pad: 0 },
  ] });
}
if (['all', '28'].includes(only)) {
  const cs = p.locator('.ij-channel-slider').first(); await cs.focus(); await p.keyboard.press('ArrowRight'); await S.sleep(1500);
  await M(p, ['menu.Process', 'menu.Filters', 'cmd.filterGaussian']);
  await S.sleep(1500);
  await dialogBtn(p, /^OK$/).click();
  const head = p.getByText(T('dlg.processStack'), { exact: true });
  await head.waitFor({ state: 'visible', timeout: 30000 });
  await S.sleep(800);
  const card = head.locator('xpath=..');
  console.log(await card.innerText());
  const cbx = await bx(card);
  await S.capture(p, out(lang, 'traiter-pile.png'), { clip: { x: Math.max(0, cbx.x - 90), y: Math.max(0, cbx.y - 70), width: cbx.width + 180, height: cbx.height + 140 } });
  await card.getByRole('button', { name: T('dlg.cancel'), exact: true }).click();
  await S.sleep(1200);
  await cs.focus(); await p.keyboard.press('Home'); await S.sleep(1200);
}
if (['all', '25'].includes(only)) {
  await M(p, ['menu.Image', 'menu.Stacks', 'cmd.stackOrthoViews']);
  await S.sleep(5000);
  await p.mouse.move(1500, 880); await S.sleep(500);
  const panes = p.locator('.ij-pane');
  const stages = p.locator('.ij-stage');
  const nS = await stages.count();
  const canv = []; for (let i = 0; i < nS; i++) canv.push(await stages.nth(i).locator('canvas').first().boundingBox());
  console.log(JSON.stringify(canv));
  const xy = canv[0];
  const imgBoxOf = async (i) => {
    const stage = await bx(panes.nth(i).locator('.ij-stage'));
    const sub = await panes.nth(i).locator('.ij-subtitle').innerText();
    const tab = await p.locator('.ij-tab').nth(i).innerText();
    const dims = sub.match(/[(]([0-9]+)x([0-9]+)[)]/);
    const zoom = parseFloat(tab.match(/([0-9.]+)%/)[1]) / 100;
    const w = Number(dims[1]) * zoom, h = Number(dims[2]) * zoom;
    return { x: stage.x + stage.width / 2 - w / 2, y: stage.y + stage.height / 2 - h / 2, width: w, height: h };
  };
  await S.capture(p, out(lang, 'vues-orthogonales.png'), { targets: [
    { box: { x: xy.x + xy.width / 2 - 256, y: xy.y + xy.height / 2 - 256, width: 512, height: 512 }, n: 1, side: 'tl', pad: 0 },
    { box: await imgBoxOf(1), n: 2, side: 'tl', pad: 0 },
    { box: await imgBoxOf(2), n: 3, side: 'tl', pad: 0 },
    { box: { x: xy.x + xy.width / 2 - 8, y: xy.y + xy.height / 2 - 8, width: 16, height: 16 }, n: 4, side: 'right', pad: 4, noBox: false },
  ] });
}
await b.close();
