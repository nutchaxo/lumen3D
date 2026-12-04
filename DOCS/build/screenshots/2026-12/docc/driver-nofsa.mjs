// Interactive driver: holds a browser; evaluates cmd.mjs-style snippets dropped in cmd/<n>.js
import * as S from '../lib/shots.mjs';
import fs from 'fs';
const lang = process.argv[2] || 'en', id = process.argv[3] || 'live/Demo-Lumen3D-E85-Em1-30min-2ch-4tp';
const dir = new URL('./cmd/', import.meta.url).pathname.slice(1);
fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(dir)) fs.unlinkSync(dir + f);
const b = await S.launch();
const p = await S.newPage(b, { lang });
await p.context().addInitScript(() => { try { delete window.showDirectoryPicker; Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true }); } catch (_) {} });
const SAMPLE = new URL('./sample/demo-images', import.meta.url).pathname.slice(1);
p.on('filechooser', async (fc) => { console.log('filechooser dir=' + fc.isMultiple()); await fc.setFiles(SAMPLE); });
globalThis.LANG = lang;
globalThis.b = b; globalThis.p = p; globalThis.S = S;
const OUT = new URL('./probe/', import.meta.url).pathname.slice(1);
globalThis.OUT = OUT;
await S.openViewer(p, id);
await S.openAdvancedStudio(p);
console.log('READY');
fs.writeFileSync(dir + 'ready', '1');
let n = 1;
for (;;) {
  const f = dir + n + '.js';
  if (fs.existsSync(f)) {
    await S.sleep(200);
    const code = fs.readFileSync(f, 'utf8');
    let out;
    try { out = await (new (Object.getPrototypeOf(async function(){}).constructor)('p', 'S', 'b', 'OUT', code))(p, S, b, OUT); }
    catch (e) { out = 'ERR ' + e.message; }
    fs.writeFileSync(dir + n + '.out', typeof out === 'string' ? out : String(JSON.stringify(out, null, 1)));
    n++;
    if (fs.existsSync(dir + 'quit')) break;
  } else if (fs.existsSync(dir + 'quit')) break;
  else await S.sleep(300);
}
await b.close();
