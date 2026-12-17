const { chromium } = require('playwright');
const BASE = process.env.LUMEN_SHOTS_BASE || 'http://localhost:8095';
const DS = {
  e85: '3d/Egfl7eGFP-E85-Em1-10122024-DAPI-Pecam1647-10x-07xzoom-2x2Tiles-stack_Stitch',
  e825: '3d/Egfl7eGFP-E825-Em2-10122024-DAPI-Pecam1647-10x-07xzoom-2x2Tiles-stack_Stitch',
};
async function launch(opts = {}) {
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: opts.w || 1600, height: opts.h || 900 }, deviceScaleFactor: opts.dpr || 1, locale: 'en-US' });
  await ctx.addInitScript(() => { try { localStorage.setItem('lumen3d.lang', 'en'); localStorage.setItem('iribhm-lang', 'en'); localStorage.setItem('lumen3d.cookieConsent', '1'); } catch (e) {} });
  const page = await ctx.newPage();
  page.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url().replace(BASE, '')); });
  return { browser, page };
}
async function openViewer(page, key, qs = '') {
  const id = DS[key] || key;
  await page.goto(`${BASE}/viewer.html?id=${encodeURIComponent(id)}${qs}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.ViewerApp && ViewerApp._isReady && ViewerApp._isReady(), null, { timeout: 90000 });
  await page.waitForTimeout(9000); // bricks streaming
}
module.exports = { launch, openViewer, BASE, DS };
