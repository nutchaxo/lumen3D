import { S, loadLang, waitImage, toZProjectDialog, outFile, LANGS, norm } from './lib.mjs';
import { menu, dialogBtn } from './menu.mjs';
export { S, loadLang, waitImage, toZProjectDialog, outFile, LANGS, norm, menu, dialogBtn };

/** Menu by lang keys. */
export const mk = (T) => (page, keys, o) => menu(page, keys.map((k) => T(k)), o);

/** Open the Advanced Studio on F6TEST with a projection ('max'|'stack'|...) at the 512 level. Returns {T, p, b}. */
export async function openF6(b, lang, { proj = 'proj.max', level = 2, id = '3d/F6TEST-E85', separate = false } = {}) {
  const T = loadLang(lang);
  const p = await S.newPage(b, { lang });
  const dlg = await toZProjectDialog(p, id);
  const sels = dlg.locator('select');
  await sels.nth(0).selectOption({ label: T(proj) });
  await sels.nth(1).selectOption({ index: level });
  if (separate) await dlg.locator('input[type=checkbox]').first().check();
  await S.sleep(300);
  await dialogBtn(p, /^(OK)$/).click();
  await waitImage(p);
  return { T, p };
}

export const bx = async (loc) => { const b = await loc.first().boundingBox(); if (!b) throw new Error('no box'); return b; };
export const union = (...bs) => { const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y)), x1 = Math.max(...bs.map((b) => b.x + b.width)), y1 = Math.max(...bs.map((b) => b.y + b.height)); return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }; };
export const winByTitle = (p, re) => p.locator('.ij-window').filter({ has: p.locator('.ij-window-title', { hasText: re }) }).first();
export async function closeAll(p) { for (let i = 0; i < 10; i++) { const c = p.locator('.ij-window-close'); if (!(await c.count())) break; await c.first().click(); await S.sleep(150); } }
export async function dragWin(p, win, dx, dy) {
  const t = await bx(win.locator('.ij-window-title'));
  const x = t.x + 20, y = t.y + t.height / 2;
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 5 }); await p.mouse.move(x + dx, y + dy, { steps: 5 }); await p.mouse.up(); await S.sleep(300);
}
/** crop of the dialog (with margin) */
export async function dialogClip(p, m = 24) { const b = await bx(p.locator('.ij-dialog')); return { x: Math.max(0, b.x - m), y: Math.max(0, b.y - m), width: b.width + 2 * m, height: b.height + 2 * m }; }
export const out = (lang, rel) => outFile(lang, 'ch13a/' + rel);
export const TMP = 'C:/Users/Nutchaxo/AppData/Local/Temp/claude/ce78ef91bcda473d/718bebc3-16ee-473c-81a1-4598b1beba42/scratchpad/docs/shots/docb/out';
