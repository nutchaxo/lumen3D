// Draws the logo of every plugin: a rounded tile in the colour of its placement with the
// lucide icon it declares (ICONS overrides it), white.
// node tools/plugin_shots/logos.js [id ...] -> js/modules/<placement>/<id>/assets/logo.png (256x256)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '..', '..');
const ICONS = { 'gaussian-filter': 'waves', histogram: 'bar-chart-3', fluorescence: 'sparkles', 'natural-fluorescence': 'sun', 'structure-dvr': 'box', 'screenshot-sandboxed': 'shield-check', 'orientation-axes': 'move-3d', 'orientation-2d': 'compass', 'toggle-volume': 'scan-eye', 'presentation-mode': 'presentation' };
const PALETTE = { tools: ['#2f6bff', '#1b3fa8'], channels: ['#14b87a', '#0b6b47'], shaders: ['#8b5cf6', '#4c2a9e'], studio: ['#ff8a1f', '#b3480a'] };
(async () => {
  const only = process.argv.slice(2);
  const plugins = [];
  for (const pl of Object.keys(PALETTE)) {
    const dir = path.join(REPO, 'js/modules', pl);
    for (const id of fs.readdirSync(dir)) {
      const pj = path.join(dir, id, 'plugin.json');
      if (fs.existsSync(pj)) { const m = JSON.parse(fs.readFileSync(pj, 'utf8')); plugins.push({ id, pl, icon: ICONS[id] || m.icon || 'puzzle', dir: path.join(dir, id) }); }
    }
  }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 400, height: 400 }, deviceScaleFactor: 1 });
  await page.setContent('<body style="margin:0;background:transparent"></body>');
  await page.addScriptTag({ path: REPO + '/js/vendor/lucide.min.js' });
  for (const p of plugins) {
    if (only.length && !only.includes(p.id)) continue;
    const [a, b] = PALETTE[p.pl];
    await page.evaluate(({ icon, a, b }) => {
      document.body.innerHTML = `<div id="t" style="width:256px;height:256px;border-radius:58px;background:linear-gradient(145deg,${a},${b});display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 3px rgba(255,255,255,.14)"><i data-lucide="${icon}" style="width:136px;height:136px;color:#fff;stroke-width:1.7"></i></div>`;
      lucide.createIcons();
    }, { icon: p.icon, a, b });
    fs.mkdirSync(path.join(p.dir, 'assets'), { recursive: true });
    await page.locator('#t').screenshot({ path: path.join(p.dir, 'assets', 'logo.png'), omitBackground: true });
    console.log(p.id, p.pl, p.icon);
  }
  await browser.close();
})();
