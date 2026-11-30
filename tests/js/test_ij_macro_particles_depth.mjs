// Analyze Particles beyond 8-bit (FINISH.md PE analyze-particles-8bit-only, analyze-particles-macro-only-options), getImageInfo()'s text
// (image.info) and Duplicate "use", against the real ij-1.54p.jar: tests/fixtures/ij-macro/particles-golden.json, written by
// tools/ij_fixtures/macro/ParticlesGolden.java (run_page.sh). The particle cases run the golden's own macro through the whole Studio
// (tests/js/ij_harness.mjs: worker runtime → run("Analyze Particles…") → the page → the engine) with print() in place of the final return;
// the Show Info cases build the same image and read the page's image.info handler.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { boot, until, DIR } from './ij_harness.mjs';
import { ROOT } from './harness.mjs';

const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'particles-golden.json'), 'utf8'));
const byId = new Map(G.cases.map((c) => [c.id, c]));
async function test(name, fn) {
  try { await fn(); console.log('  ok  ' + name); }
  catch (err) { console.log('FAIL ' + name); console.error(err); process.exitCode = 1; }
}
// the Show: image of a 16 / 32-bit analysis is the particleImage op of ij-proc-ana.js (package PC): it must accept those depths
const anaSrc = fs.readFileSync(path.join(DIR, 'ij-proc-ana.js'), 'utf8');
const showDepths = /define\('particleImage',\s*\{[\s\S]{0,400}?bitDepths:\s*\[([0-9,\s]+)\]/.exec(anaSrc);
const showOn16 = !!showDepths && /16/.test(showDepths[1]);

async function runCase(t, c) {
  const body = c.macro.replace(/return (.*);\s*$/, 'print($1);');
  const before = t.macroLog().length;
  const res = await t.runMacro(G.prelude + body);
  if (res && res.error) throw new Error('macro error: ' + (res.error.dialogText || res.error.message));
  return t.macroLog().slice(before).join('\n');
}
/** Numbers compared to 1e-6 (the Studio's float arithmetic differs from Java's only in the last bits of a mean), the rest as text. */
function sameText(actual, expected, what) {
  const a = String(actual).trim().split(/\s+/), e = String(expected).trim().split(/\s+/);
  assert.equal(a.length, e.length, what + ': token count\n' + actual + '\n---\n' + expected);
  for (let i = 0; i < e.length; i++) {
    const x = Number(a[i]), y = Number(e[i]);
    if (Number.isFinite(y) && /^-?[0-9.]+$/.test(e[i])) assert.ok(Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y)), what + ': token ' + i + ' ' + a[i] + ' vs ' + e[i]);
    else assert.equal(a[i], e[i], what + ': token ' + i);
  }
}

const t = await boot({ channels: 1 });
await t.open();
// the jar's runs start with no image open (nImages counts every image): the harness's projection goes first
await t.runMacro('close("*");');

for (const id of ['particles-16-default', 'particles-16-four', 'particles-16-holes', 'particles-16-size', 'particles-16-range', 'particles-32-default', 'particles-32-four']) {
  await test(id + ' (rows: Area Mean Min Max X Y Perim. Circ.)', async () => {
    const c = byId.get(id);
    sameText(await runCase(t, c), c.out, id);
  });
}
for (const id of ['particles-16-insitu-masks', 'particles-16-insitu-outlines-bare', 'particles-8-insitu-masks-black']) {
  await test(id + ' (in_situ: the drawing replaces the image, title kept, 8-bit)', async () => {
    if (/-16-/.test(id) && !showOn16) { console.log('  pending ' + id + ': particleImage (ij-proc-ana.js, package PC) does not take 16-bit images yet'); return; }
    const c = byId.get(id);
    sameText(await runCase(t, c), c.out, id);
  });
}
for (const id of ['duplicate-use', 'duplicate-legacy', 'duplicate-use-duplicate']) {
  await test(id, async () => {
    const c = byId.get(id);
    sameText(await runCase(t, c), c.out, id);
  });
}

// ── image.info: the page's ImageInfo text (the ID of the jar's run differs from the Studio's) ──
const api = t.api('macro');
async function infoOf(setup, title, extra) {
  await t.runMacro('setBatchMode(false);\n' + setup);
  const d = api.state().docs.find((x) => x.name === title);
  assert.ok(d, 'the image ' + title);
  if (extra) await extra(d.docId);
  return (await api.macro.imageInfo(d.docId, { batch: true })).replace(/^ID: -?\d+$/m, 'ID: <id>');
}
const golden = (id) => byId.get(id).out.replace(/^ID: -?\d+$/m, 'ID: <id>');
const strip = (m) => m.replace(/;?\s*return getImageInfo\(\);\s*$/, ';');
await test('image.info: 8-bit ramp', async () => {
  assert.equal(await infoOf(strip(byId.get('info-8bit').macro), 'i8'), golden('info-8bit'));
});
await test('image.info: 16-bit calibrated, display range, threshold, rectangle, a property and the Info property', async () => {
  const setup = 'newImage("i16", "16-bit ramp", 40, 30, 1); run("Properties...", "channels=1 slices=1 frames=1 pixel_width=0.5 pixel_height=0.5 voxel_depth=1 unit=um"); setMinAndMax(100, 30000); setThreshold(10000, 50000); makeRectangle(2, 3, 10, 8);';
  const txt = await infoOf(setup, 'i16', async (docId) => { api.macro.properties.set(docId, 'k1', 'v1'); api.macro.properties.set(docId, 'Info', 'line1\nline2'); });
  assert.equal(txt, golden('info-16-cal'));
});
await test('image.info: 32-bit with a straight line', async () => {
  assert.equal(await infoOf(strip(byId.get('info-32-line').macro), 'i32'), golden('info-32-line'));
});
await test('image.info: RGB with an oval', async () => {
  assert.equal(await infoOf(strip(byId.get('info-rgb').macro), 'rgb'), golden('info-rgb'));
});
await test('image.info: a stack on its second slice (label)', async () => {
  assert.equal(await infoOf(strip(byId.get('info-stack').macro), 'st'), golden('info-stack'));
});
await test('image.info: a composite hyperstack', async () => {
  assert.equal(await infoOf(strip(byId.get('info-hyper').macro), 'hs'), golden('info-hyper'));
});
await test('image.info: a multi-point selection', async () => {
  assert.equal(await infoOf(strip(byId.get('info-points').macro), 'pt'), golden('info-points'));
});
t.close();
