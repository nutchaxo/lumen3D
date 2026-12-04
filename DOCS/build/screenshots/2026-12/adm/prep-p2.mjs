// P2: custom pages, versions, a draft edit, a deleted page. Run once on the instance copy (language independent).
import { S, api } from './common.mjs';
const loc = (en, fr, es, nl) => ({ en, fr, es, nl });
const sec = (widgets) => ({ id: 's' + Math.random().toString(36).slice(2, 8), props: { fullWidth: false, padY: 48, maxWidth: 1080, gap: 24, vAlign: 'stretch', bg: '' },
  columns: [{ id: 'c' + Math.random().toString(36).slice(2, 8), width: 12, props: {}, widgets }] });
const w = (type, text, props) => ({ id: 'w' + Math.random().toString(36).slice(2, 8), type, text, props });
const proto = (v) => ({ sections: [sec([
  w('heading', loc('Imaging protocols', 'Protocoles d\u2019imagerie', 'Protocolos de imagen', 'Beeldvormingsprotocollen'), { level: '2', align: 'left' }),
  w('richtext', v === 1
    ? loc('How we prepare, clear and image an embryo before it reaches the viewer.', 'Comment nous pr\u00e9parons, \u00e9claircissons et imageons un embryon avant le viewer.', 'C\u00f3mo preparamos, aclaramos y obtenemos im\u00e1genes de un embri\u00f3n antes del visor.', 'Hoe we een embryo voorbereiden, doorzichtig maken en afbeelden voordat het in de viewer komt.')
    : loc('Revised protocol: clearing now takes two days instead of three.', 'Protocole r\u00e9vis\u00e9 : l\u2019\u00e9claircissement prend d\u00e9sormais deux jours au lieu de trois.', 'Protocolo revisado: el aclarado dura ahora dos d\u00edas en lugar de tres.', 'Herzien protocol: het doorzichtig maken duurt nu twee dagen in plaats van drie.'), { align: 'left' }),
  w('image', undefined, { src: 'config/uploads/lab-bench.png', alt: loc('Lab bench', 'Paillasse', 'Banco de laboratorio', 'Labtafel'), align: 'center', width: '', height: '', fit: '', href: '', caption: {} }),
])] });
const simple = (title, body) => ({ sections: [sec([w('heading', title, { level: '2', align: 'left' }), w('richtext', body, { align: 'left' })])] });

const b = await S.launch();
const p = await S.newPage(b, { lang: 'en' });
await S.adminLogin(p, { hash: '#pages' });
const inst = await api(p, '/api/site.php?action=get&doc=instance', null, 'GET');
const nav = (inst.data && (inst.data.doc || inst.data)) ;
console.log('instance get', inst.status, Object.keys(inst.data || {}).slice(0, 8));

async function makePage(slug, title, content) {
  const c = await api(p, `/api/site.php?action=save&create=1&doc=pages/${slug}`, { title, published: content, draft: content });
  const pub = await api(p, `/api/site.php?action=publish&doc=pages/${slug}`, {});
  console.log('page', slug, c.status, pub.status);
}
await makePage('protocols', loc('Protocols', 'Protocoles', 'Protocolos', 'Protocollen'), proto(1));
await makePage('methods', loc('Methods', 'M\u00e9thodes', 'M\u00e9todos', 'Methoden'), simple(loc('Methods', 'M\u00e9thodes', 'M\u00e9todos', 'Methoden'), loc('Confocal and light-sheet acquisition settings.', 'R\u00e9glages d\u2019acquisition confocale et feuillet de lumi\u00e8re.', 'Ajustes de adquisici\u00f3n confocal y de l\u00e1mina de luz.', 'Instellingen voor confocale en lichtblad-opnames.')));
await makePage('old-page', loc('Old page', 'Ancienne page', 'P\u00e1gina antigua', 'Oude pagina'), simple(loc('Old page', 'Ancienne page', 'P\u00e1gina antigua', 'Oude pagina'), loc('This page will be deleted.', 'Cette page sera supprim\u00e9e.', 'Esta p\u00e1gina se eliminar\u00e1.', 'Deze pagina wordt verwijderd.')));
await b.close();
