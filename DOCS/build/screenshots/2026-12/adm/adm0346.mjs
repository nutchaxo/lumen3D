// ADM-03 tab-pages, ADM-04 tab-pages-io, ADM-05 pages-io-versions, ADM-06 pages-io-import
import { S, LANGS, OUTDIR, SCRATCH, shoot } from './common.mjs';
const only = (process.env.ONLY || '03,04,05,06').split(',');
const FILE = `${SCRATCH}/shots/adm/pages-export.lumen-pages.json`;
const CL = { x: 248, y: 0, width: 1352 };
const b = await S.launch();
for (const lang of LANGS) {
  console.log('lang', lang);
  const out = (f) => `${OUTDIR[lang]}/${f}`;
  if (only.includes('03')) {
    const p = await S.newPage(b, { lang, height: 950 });
    await S.adminLogin(p, { hash: '#pages' });
    await S.until(() => p.evaluate(() => !!document.querySelector('#pages-select')), { what: 'pages tab' });
    await p.selectOption('#pages-select', 'home');
    await S.sleep(5000); // the preview iframe renders the real home page
    await shoot(p, 'ADM-03', lang, out('tab-pages.png'), [
      { sel: '#pages-select', n: 1, side: 'top' }, { sel: '#pages-new', n: 2, side: 'top' }, { sel: '#pages-loc', n: 3, side: 'top' },
      { sel: '#pages-edit', n: 4, side: 'right' }, { sel: '#pages-delete', n: 5, side: 'top' }, { sel: '#pages-export', n: 6, side: 'top' }, { sel: '#pages-import', n: 7, side: 'top' } ],
      { clip: { ...CL, height: 850 } });
    await p.context().close();
  }
  if (only.includes('04') || only.includes('05') || only.includes('06')) {
    const p = await S.newPage(b, { lang, height: 1500 });
    p.on('dialog', (d) => d.dismiss());
    await S.adminLogin(p, { hash: '#pages-io' });
    await S.until(() => p.evaluate(() => document.querySelectorAll('section.pio-card').length >= 5), { what: 'cards' });
    await S.sleep(2500);
    if (only.includes('04')) {
      const head = (s) => `section.pio-card[data-slug="${s}"] .pio-card-head`;
      await shoot(p, 'ADM-04', lang, out('tab-pages-io.png'), [
        { sel: '.adm-nav-item[data-tab="pages-io"]', n: 1, side: 'right' }, { sel: '#pio-refresh', n: 2, side: 'bottom' },
        { sel: '#pio-import-btn', n: 3, side: 'bottom' }, { sel: '#pio-export-btn', n: 4, side: 'bottom' }, { sel: '#pio-site', n: 5, side: 'left' },
        { sel: '#pio-drop', n: 6, side: 'right' }, { sel: head('protocols'), n: 7, side: 'right' },
        { sel: head('methods'), n: 8, side: 'right' }, { sel: head('old-page'), n: 9, side: 'right' } ], { clip: { x: 0, y: 0, width: 1600, height: 1000 } });
    }
    if (only.includes('05')) {
      await p.locator('section.pio-card[data-slug="protocols"] .pio-toggle').click();
      await S.until(() => p.evaluate(() => document.querySelectorAll('section.pio-card[data-slug="protocols"] .pio-row').length === 3), { what: 'three versions' });
      await S.sleep(2500);
      // the menu of the "saved" (second) version
      await p.locator('section.pio-card[data-slug="protocols"] .pio-row').nth(1).locator('[data-key$=":more"]').click();
      await S.sleep(800);
      const R = 'section.pio-card[data-slug="protocols"] .pio-row';
      await shoot(p, 'ADM-05', lang, out('pages-io-versions.png'), [
        { sel: `${R} .pio-label`, n: 1, side: 'bottom', nth: 2 },
        { sel: `${R}:nth-child(3) .pio-badge.is-active`, n: 2, side: 'bottom', dx: 30 },
        { sel: `${R} [data-key$=":activate"]`, n: 3, side: 'top', nth: 1 }, { sel: `${R} [data-key$=":edit"]`, n: 4, side: 'top', nth: 1 },
        { sel: `${R} [data-key$=":rename"]`, n: 5, side: 'top', nth: 1 }, { sel: `${R} [data-key$=":export"]`, n: 6, side: 'top', nth: 1 },
        { sel: `${R} .pio-menu`, n: 7, side: 'right', nth: 0 }, { sel: 'section.pio-card[data-slug="protocols"] .pio-page-actions', n: 8, side: 'top' } ],
        { clip: { ...CL, height: 1000 } });
      await p.keyboard.press('Escape');
    }
    if (only.includes('06')) {
      await p.reload(); await S.sleep(2500);
      await p.setInputFiles('#pio-file', FILE);
      await S.until(() => p.evaluate(() => !!document.querySelector('.pio-report') && !!document.querySelector('#pio-go')), { what: 'verification', timeout: 60000 });
      await S.sleep(1500);
      // a native <select> cannot be photographed open: show its list as a list box
      await p.evaluate(() => { const s = document.querySelector('.pio-imp-row select'); if (s) { s.size = s.options.length; s.style.height = 'auto'; } });
      await S.sleep(500);
      const bottom = await p.evaluate(() => Math.ceil(document.querySelector('#pio-go').getBoundingClientRect().bottom) + 40);
      await shoot(p, 'ADM-06', lang, out('pages-io-import.png'), [
        { sel: '.pio-report', n: 1, side: 'right', dx: -70 }, { sel: '.pio-check.is-warn', n: 2, side: 'right', dx: -70 },
        { sel: '.pio-verdict', n: 3, side: 'right', dx: -70 }, { sel: '.pio-imp-row input[type=checkbox]', n: 4, side: 'left' },
        { sel: '.pio-imp-row input[type=text]', n: 5, side: 'bottom' }, { sel: '.pio-imp-row select', n: 6, side: 'right', dx: -40 },
        { sel: 'fieldset.pio-fieldset', n: 7, side: 'right', dx: -70 }, { sel: '#pio-go', n: 8, side: 'right' } ],
        { clip: { ...CL, height: Math.min(1500, bottom) } });
    }
    await p.context().close();
  }
}
await b.close();
