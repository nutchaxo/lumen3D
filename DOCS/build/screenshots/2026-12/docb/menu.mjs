import { S, norm } from './lib.mjs';

/** Click a menu path of labels (as shown): ['File','Open from Library…']. */
export async function menu(page, path, { stopBeforeLast = false } = {}) {
  const want = path.map(norm);
  const titles = page.locator('.ij-menu-title');
  const n = await titles.count();
  let title = null;
  for (let i = 0; i < n; i++) {
    if (norm(await titles.nth(i).innerText()) === want[0]) { title = titles.nth(i); break; }
  }
  if (!title) throw new Error('menu title not found: ' + path[0]);
  await title.click();
  await S.sleep(300);
  const last = stopBeforeLast ? path.length - 1 : path.length;
  for (let i = 1; i < last; i++) {
    const rows = page.locator('.ij-menu-panel .ij-menu-item');
    const m = await rows.count();
    let row = null;
    for (let k = 0; k < m; k++) {
      const label = norm(await rows.nth(k).locator('.ij-menu-label').innerText().catch(() => ''));
      if (label === want[i] && (await rows.nth(k).isVisible())) { row = rows.nth(k); break; }
    }
    if (!row) throw new Error('menu item not found: ' + path[i]);
    if (i < path.length - 1) { await row.hover(); await S.sleep(400); } else { await row.click(); }
  }
  await S.sleep(500);
}
export const dialogBtn = (page, label) => page.locator('.ij-dialog button').filter({ hasText: label }).first();
