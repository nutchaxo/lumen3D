import { S, api } from './common.mjs';
const loc = (en, fr, es, nl) => ({ en, fr, es, nl });
const rid = () => Math.random().toString(36).slice(2, 8);
const protoDoc = (text) => ({ sections: [{ id: 's' + rid(), props: { fullWidth: false, padY: 48, maxWidth: 1080, gap: 24, vAlign: 'stretch', bg: '' }, columns: [{ id: 'c' + rid(), width: 12, props: {}, widgets: [
  { id: 'w' + rid(), type: 'heading', text: loc('Imaging protocols', 'Protocoles d’imagerie', 'Protocolos de imagen', 'Beeldvormingsprotocollen'), props: { level: '2', align: 'left' } },
  { id: 'w' + rid(), type: 'richtext', text, props: { align: 'left' } },
  { id: 'w' + rid(), type: 'image', props: { src: 'config/uploads/lab-bench.png', alt: loc('Lab bench', 'Paillasse', 'Banco de laboratorio', 'Labtafel'), align: 'center', width: '', height: '', fit: '', href: '', caption: {} } } ] }] }] });
const T2 = loc('Revised protocol: clearing now takes two days instead of three.', 'Protocole révisé : l’éclaircissement prend désormais deux jours au lieu de trois.', 'Protocolo revisado: el aclarado dura ahora dos días en lugar de tres.', 'Herzien protocol: het doorzichtig maken duurt nu twee dagen in plaats van drie.');
const T3 = loc('Working copy: the imaging step is being rewritten.', 'Copie de travail : l’étape d’imagerie est en cours de réécriture.', 'Copia de trabajo: se está reescribiendo el paso de imagen.', 'Werkversie: de beeldvormingsstap wordt herschreven.');
const METH2 = loc('Confocal settings updated for 2026.', 'Réglages confocaux mis à jour pour 2026.', 'Ajustes confocales actualizados para 2026.', 'Confocale instellingen bijgewerkt voor 2026.');

const b = await S.launch();
const p = await S.newPage(b, { lang: 'en' });
const prompts = [];
let nextAnswer = null;
p.on('dialog', async (d) => { prompts.push(d.type() + ': ' + d.message().slice(0, 80)); if (d.type() === 'prompt') await d.accept(nextAnswer ?? d.defaultValue()); else await d.accept(); });
await S.adminLogin(p, { hash: '#pages' });

// navigation entries (custom pages are visible in the public menu once published)
const inst = (await api(p, '/api/site.php?action=get&doc=instance', null, 'GET')).data;
inst.nav = inst.nav || {}; inst.nav.customPages = [
  { slug: 'protocols', label: loc('Protocols', 'Protocoles', 'Protocolos', 'Protocollen'), show: true },
  { slug: 'methods', label: loc('Methods', 'Méthodes', 'Métodos', 'Methoden'), show: true },
  { slug: 'old-page', label: loc('Old page', 'Ancienne page', 'Página antigua', 'Oude pagina'), show: true } ];
console.log('nav', (await api(p, '/api/site.php?action=save&doc=instance&merge=nav.customPages', inst)).status);

await S.adminTab(p, '#pages-io', 2500);
const toggle = (slug) => p.locator(`section.pio-card[data-slug="${slug}"] .pio-toggle`);
const card = (slug) => p.locator(`section.pio-card[data-slug="${slug}"]`);
async function capture(slug, name) {
  if (!(await card(slug).evaluate((e) => e.classList.contains('is-open')))) await toggle(slug).click();
  await S.sleep(500);
  nextAnswer = name;
  await card(slug).locator('[data-key="capture"]').click();
  await S.until(async () => (await card(slug).locator('.pio-row').count()) > 0, { what: 'a version row', timeout: 15000 });
  await S.sleep(800);
}
await capture('protocols', 'Initial protocol');
await api(p, '/api/site.php?action=save&doc=pages/protocols', { title: loc('Protocols', 'Protocoles', 'Protocolos', 'Protocollen'), published: protoDoc(T2), draft: protoDoc(T2) });
await api(p, '/api/site.php?action=publish&doc=pages/protocols', {});
await p.reload(); await S.sleep(2500);
await capture('protocols', 'Revised protocol');
await api(p, '/api/site.php?action=save&doc=pages/protocols', { title: loc('Protocols', 'Protocoles', 'Protocolos', 'Protocollen'), published: protoDoc(T3), draft: protoDoc(T3) });
await p.reload(); await S.sleep(2500);
// activate the oldest version -> automatic "Before activation" copy
await toggle('protocols').click(); await S.sleep(800);
const rows = await card('protocols').locator('.pio-row .pio-label').allInnerTexts(); console.log('rows', rows);
const v1 = card('protocols').locator('.pio-row', { hasText: 'Initial protocol' });
await v1.locator('[data-key^="row:"][data-key$=":activate"]').click();
await S.sleep(2500);
console.log('rows after', await card('protocols').locator('.pio-row .pio-label').allInnerTexts());

// methods: one saved version, then the live page changes -> "Modified since"
await p.reload(); await S.sleep(2500);
await capture('methods', 'Methods 2025');
const mt = loc('Methods', 'Méthodes', 'Métodos', 'Methoden');
await api(p, '/api/site.php?action=save&doc=pages/methods', { title: mt, published: protoDoc(METH2), draft: protoDoc(METH2) });
// old-page: one version, then deleted from the Pages tab
await p.reload(); await S.sleep(2500);
await capture('old-page', 'Last version');
await S.adminTab(p, '#pages', 2500);
await p.selectOption('select', 'old-page').catch(async () => console.log('select failed'));
await S.sleep(1500);
await p.locator('button', { hasText: /^\s*Delete\s*$/ }).first().click();
await S.sleep(3000);
await S.adminTab(p, '#pages-io', 3000);
console.log('chips', await p.locator('.pio-card').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').slice(0, 120))));
console.log(prompts);
await p.screenshot({ path: 'ex-pio2.png' });
await b.close();
