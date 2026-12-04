// Shared helpers of the Administrator-guide captures (instance copy on port 8141).
import * as S from '../lib/shots.mjs';
import fs from 'fs';
import path from 'path';
export { S };
export const LANGS = (process.env.LANGS || 'fr,en,es,nl').split(',');
export const REPO = 'D:/Coding/WebPlatform';
export const SCRATCH = 'C:/Users/Nutchaxo/AppData/Local/Temp/claude/ce78ef91bcda473d/718bebc3-16ee-473c-81a1-4598b1beba42/scratchpad/docs';
export const OUTDIR = { fr: `${REPO}/DOCS/admin-guide/img`, en: `${REPO}/DOCS/admin-guide/img-en`, es: `${REPO}/DOCS/admin-guide/img-es`, nl: `${REPO}/DOCS/admin-guide/img-nl` };
export const LOG = `${SCRATCH}/shots/adm/log`;
fs.mkdirSync(LOG, { recursive: true });

/** In-page fetch with the CSRF token (preparation only). */
export async function api(page, url, body, method = 'POST') {
  return page.evaluate(async ([url, body, method]) => {
    const st = await (await fetch('/api/auth.php?action=status', { credentials: 'same-origin' })).json();
    const r = await fetch(url, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': st.csrf || '' }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    const txt = await r.text(); let data = null; try { data = JSON.parse(txt); } catch (_) {}
    return { status: r.status, ok: r.ok, data, txt: data ? undefined : txt.slice(0, 200) };
  }, [url, body, method]);
}

/** Text of the first element matching `sel` (what a callout points at), whitespace squeezed. */
export async function textOf(page, sel, nth = 0) {
  return page.evaluate(([sel, nth]) => {
    const e = document.querySelectorAll(sel)[nth];
    if (!e) return null;
    return (e.getAttribute('aria-label') || e.innerText || e.textContent || e.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  }, [sel, nth]);
}

/** Capture with numbered callouts (no text pill: the numbers are explained in the legend, like the earlier pictures).
 * Records, per language, the exact on-screen label of every callout in LOG/<id>.<lang>.json. */
export async function shoot(page, id, lang, file, targets, opts = {}) {
  const rows = [];
  for (const t of targets) {
    let label = t.text !== undefined ? t.text : (t.sel ? await textOf(page, t.sel, t.nth || 0) : '');
    rows.push({ n: t.n, label, sel: t.sel || '(box)' });
  }
  await S.capture(page, file, { targets, clip: opts.clip, sel: opts.sel });
  fs.writeFileSync(path.join(LOG, `${id}.${lang}.json`), JSON.stringify({ file, rows }, null, 1));
}
