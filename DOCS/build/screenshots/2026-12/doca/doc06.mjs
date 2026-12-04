import { S, outDir, LANGS } from './common.mjs';
const b = await S.launch();
for (const lang of LANGS) {
  const p = await S.newPage(b, { lang });
  await S.openViewer(p, '3d/F6TEST-E85');
  await p.evaluate(() => ViewerApp._applyZstackState({ active: true }));
  await S.sleep(2500);
  await p.evaluate(() => ViewerApp.openStudio());
  await p.waitForSelector('#studio-mode-switch:not(.hidden) button', { timeout: 60000 });
  await S.sleep(3000);
  // wait for any studio progress indicator to disappear (native pass)
  await S.until(() => p.evaluate(() => ![...document.querySelectorAll('[class*=progress], [id*=progress]')].some(e => e.offsetParent && /studio|slice/i.test((e.id + e.className + (e.closest('#studio-overlay,[id*=studio]')?.id || ''))) && e.getBoundingClientRect().height > 0 && e.closest('[id*=studio]'))), { timeout: 120000, every: 1500, what: 'studio loaded' }).catch(() => {});
  await S.sleep(2000);
  const drag = async (a, c) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, { steps: 5 }); await p.mouse.move(...c, { steps: 5 }); await p.mouse.up(); await S.sleep(500); };
  const tool = async (x, y) => { await p.mouse.click(x, y); await S.sleep(400); };
  const setRange = (id, frac) => p.evaluate(([id, frac]) => { const e = document.getElementById(id); if (!e || !e.offsetParent) return; const mn = +e.min || 0, mx = +e.max || 100; e.value = mn + (mx - mn) * frac; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, frac]);
  await tool(133, 127); await drag([560, 330], [730, 500]);
  await setRange('prop-thickness', 0.25);
  await tool(54, 167); await drag([1100, 260], [960, 380]);
  await setRange('prop-thickness', 0.3);
  await tool(54, 207); await drag([620, 600], [1000, 700]);
  await setRange('prop-thickness', 0.25); await setRange('prop-fontsize', 0.12);
  await tool(213, 207); await drag([600, 790], [800, 790]);
  await setRange('prop-thickness', 0.3); await setRange('prop-fontsize', 0.2);
  await S.sleep(500);
  // select the rectangle and rotate it by 20 degrees
  await p.mouse.click(111, 460); await S.sleep(500);
  await p.fill('#prop-rotation-num', '20'); await p.keyboard.press('Enter'); await p.keyboard.press('Tab');
  await S.sleep(1200);
  await p.screenshot({ path: `studio-${lang}-pre.png` });
  const distLabel = await p.evaluate(() => null);
  await S.capture(p, `${outDir(lang, 'ch12')}/studio.png`, { targets: [
    { sel: '.studio-tools, #studio-tools', n: 1, side: 'right', box: { x: 12, y: 105, width: 244, height: 124 } },
    { box: { x: 12, y: 290, width: 240, height: 195 }, n: 2, side: 'right', dx: -20 },
    { box: { x: 764, y: 615, width: 106, height: 26 }, n: 3, side: 'right' },
    { sel: '#studio-properties', n: 4, side: 'left' },
    { sel: '#studio-channels', n: 5, side: 'left' },
    { sel: '#btn-studio-import', n: 6, side: 'bottom' },
    { sel: '#btn-studio-export-json', n: 6, side: 'bottom' },
    { sel: '#btn-studio-export-png', n: 7, side: 'bottom' },
    { sel: '#studio-rotation-control', n: 8, side: 'bottom' },
    { sel: '#studio-minimap', n: 9, side: 'left' },
    { sel: '#studio-mode-switch', n: 10, side: 'bottom' },
  ] });
  await p.context().close();
}
await b.close();
