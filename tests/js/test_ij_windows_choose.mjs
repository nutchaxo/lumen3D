// IJWindows.choose (FINISH.md §6.1, ij-view.js) and the macro dialog widgets (§4.2): a local Studio modal (never the platform Dialog),
// on the modal stack with its own focus trap; Escape answers dismissId (nothing without one); close(id) and an aborted signal close that
// modal only; confirm() keeps working. The dialog of a macro: Yes / No / Cancel buttons (__button), password and date fields, a list of
// files, message styling, same-row and grid layout, the location, the help (HTML through the DOM; a URL opens on the click only).
import assert from 'node:assert/strict';
import { fakeDom, loadView } from './ij_view_fake_dom.mjs';

const dom = fakeDom();
const { IJWindows, IJViewPure: P } = loadView(dom);
const root = new dom.FEl('div', dom.doc);
root.clientWidth = 1000; root.clientHeight = 700;
dom.doc.body.appendChild(root);
const W = IJWindows.create({ root, t: (k, fb) => fb, topInset: 50 });
const buttonsOf = (el) => dom.byTag(el, 'button');
const text = (el) => el.textContent;
let n = 0;

// ── choose: buttons, primary, Escape → dismissId, the answer ──
{
  assert.equal(typeof IJWindows.choose, 'function', 'module level');
  const c = W.choose({ title: 'getBoolean', message: 'Proceed?\nreally', buttons: [{ id: 'yes', label: 'Yes', primary: true }, { id: 'no', label: 'No' }, { id: 'cancel', label: 'Cancel', variant: 'danger' }], dismissId: 'cancel' });
  assert.equal(typeof c.close, 'function');
  assert.equal(W.hasModal(), true);
  const box = dom.byClass(root, 'ij-choose')[0];
  assert.ok(box, 'a local modal in the Studio root');
  assert.deepEqual(dom.byClass(box, 'ij-dialog-message').map(text), ['Proceed?', 'really'], 'lines kept, never markup');
  const bs = buttonsOf(box);
  assert.deepEqual(bs.map(text), ['Yes', 'No', 'Cancel']);
  assert.ok(bs[0].classList.contains('ij-btn--primary'));
  assert.ok(bs[2].classList.contains('ij-btn--danger'));
  assert.equal(dom.doc.activeElement, bs[0], 'the primary button has the focus');
  assert.ok(parseFloat(box.style.top) >= 58, 'below the menu bar');
  bs[1].fire('click');
  assert.equal(await c.promise, 'no');
  assert.equal(W.hasModal(), false);
  n++;
}
{
  const c = W.choose({ title: 't', message: 'm', buttons: [{ id: 'a', label: 'A' }], dismissId: 'gone' });
  dom.doc.fire('keydown', { key: 'Escape' });
  assert.equal(await c.promise, 'gone', 'Escape answers dismissId');
  const c2 = W.choose({ title: 't', message: 'm', buttons: [{ id: 'a', label: 'A' }] });
  dom.doc.fire('keydown', { key: 'Escape' });
  assert.equal(W.hasModal(), true, 'no dismissId: Escape answers nothing');
  c2.close('x');
  assert.equal(await c2.promise, 'x', 'close(id) answers id');
  n++;
}

// ── two modals: close / abort reach their own only ──
{
  const ac = new AbortController();
  const lower = W.choose({ title: 'lower', message: '', buttons: [{ id: 'a', label: 'A' }], signal: ac.signal });
  const upper = W.choose({ title: 'upper', message: '', buttons: [{ id: 'b', label: 'B' }], dismissId: 'esc' });
  ac.abort();
  assert.equal(await lower.promise, null, 'an aborted signal answers null');
  assert.equal(W.hasModal(), true, 'the other modal stays');
  dom.doc.fire('keydown', { key: 'Escape' });
  assert.equal(await upper.promise, 'esc');
  const pre = new AbortController(); pre.abort();
  assert.equal(await W.choose({ title: 'x', message: '', buttons: [{ id: 'a', label: 'A' }], signal: pre.signal }).promise, null);
  assert.equal(await W.choose({ title: 'x', message: '', buttons: [] }).promise, null, 'no buttons: nothing to answer');
  n++;
}

// ── confirm() unchanged ──
{
  const pc = W.confirm({ title: 'Leave?', message: 'Unsaved', options: [{ id: 'save', label: 'Save' }, { id: 'discard', label: 'Discard' }], dismissId: 'cancel' });
  dom.doc.fire('keydown', { key: 'Escape' });
  assert.equal(await pc, 'cancel');
  n++;
}

// ── a macro dialog: Yes / No / Cancel, password, date, files, message styling, same row, grid, location, help ──
{
  const fields = [
    { type: 'message', id: 'm', label: 'Big red', fontSize: 18, color: '#ff0000', bold: true },
    { type: 'string', id: 'pw', label: 'Password', value: 'secret', password: true },
    { type: 'date', id: 'day', label: 'Day', value: '2026-11-30' },
    { type: 'path', id: 'files', label: 'Files', pathKind: 'files', value: ['/A/a.tif', '/A/b.tif'] },
    { type: 'number', id: 'x', label: 'X', value: 1 },
    { type: 'number', id: 'y', label: 'Y', value: 2, sameRow: true, insets: { top: 15, left: 40, bottom: 0 } },
    { type: 'check', id: 'c1', label: 'one', value: true, grid: { group: 'g', columns: 2 } },
    { type: 'check', id: 'c2', label: 'two', value: false, grid: { group: 'g', columns: 2 } },
    { type: 'check', id: 'c3', label: 'three', value: false, grid: { group: 'g', columns: 2 } }
  ];
  assert.equal(P.fieldProblems(fields).length, 0, String(P.fieldProblems(fields)));
  const pr = W.dialog({ title: 'Macro', fields, location: { x: 300, y: 10 }, help: { text: '<h2>Help</h2><p>Some <b>bold</b> &amp; <script>alert(1)</script>text<br>line</p><img src=x onerror=1>' },
    buttons: { kind: 'yesNoCancel', yes: 'Do it', no: 'Skip' } });
  const box = dom.byClass(root, 'ij-dialog').slice(-1)[0];
  assert.equal(parseFloat(box.style.left), 300);
  assert.equal(parseFloat(box.style.top), 50, 'setLocation is kept below the menu bar');
  const msg = dom.byClass(box, 'ij-dialog-message')[0];
  assert.equal(msg.style.fontSize, '18px'); assert.equal(msg.style.color, '#ff0000'); assert.equal(msg.style.fontWeight, 'bold');
  const inputs = dom.byTag(box, 'input');
  const pw = inputs.find((i) => i.name === 'pw');
  assert.equal(pw.type, 'password'); assert.equal(pw.autocomplete, 'new-password');
  assert.equal(inputs.find((i) => i.name === 'day').type, 'date');
  assert.equal(dom.byTag(box, 'textarea')[0].value, '/A/a.tif\n/A/b.tif');
  const lines = dom.byClass(box, 'ij-field-line');
  assert.ok(lines.some((l) => l.children.length === 2), 'addToSameRow: X and Y share a line');
  const yRow = dom.byClass(box, 'ij-field--same-row')[0];
  assert.equal(yRow.style.marginTop, '15px'); assert.equal(yRow.style.paddingLeft, '40px');
  const gridEl = dom.byClass(box, 'ij-field-grid')[0];
  assert.equal(gridEl.children.length, 3); assert.equal(gridEl.style.gridTemplateColumns, 'repeat(2, minmax(0, auto))');
  const bs = buttonsOf(box);
  assert.deepEqual(bs.map(text), ['Help', 'Cancel', 'Skip', 'Do it']);
  // the help: drawn through the DOM, a closed tag subset, scripts dropped
  bs[0].fire('click');
  const hb = dom.byClass(root, 'ij-dialog-helpbox')[0];
  assert.ok(hb);
  const body = dom.byClass(hb, 'ij-help-text')[0];
  assert.equal(body.textContent, 'HelpSome bold & textline');
  assert.deepEqual(body.children.map((c) => c.tagName), ['H2', 'P']);
  assert.ok(dom.byTag(body, 'b').length === 1 && dom.byTag(body, 'br').length === 1 && dom.byTag(body, 'img').length === 0 && dom.byTag(body, 'script').length === 0);
  dom.doc.fire('keydown', { key: 'Escape' });
  assert.equal(dom.byClass(root, 'ij-dialog-helpbox').length, 0, 'the help box closes alone');
  bs[2].fire('click');
  const v = await pr;
  assert.equal(v.__button, 'no');
  assert.equal(v.pw, 'secret'); assert.equal(v.day, '2026-11-30');
  assert.deepEqual(JSON.parse(JSON.stringify(v.files)), ['/A/a.tif', '/A/b.tif']);
  assert.equal(v.c1, true); assert.equal(v.c2, false);
  n++;
}
{
  // a help URL opens a new tab on the click only, noopener
  const pr = W.dialog({ title: 'H', fields: [{ type: 'check', id: 'a', label: 'a', value: false }], help: { url: 'https://imagej.net/ij/docs/' } });
  assert.equal(dom.opened.length, 0, 'nothing opens by itself');
  const box = dom.byClass(root, 'ij-dialog').slice(-1)[0];
  buttonsOf(box)[0].fire('click');
  assert.equal(dom.opened.length, 1);
  assert.deepEqual(dom.opened[0], ['https://imagej.net/ij/docs/', '_blank', 'noopener,noreferrer']);
  dom.doc.fire('keydown', { key: 'Enter' });
  assert.deepEqual(JSON.parse(JSON.stringify(await pr)), { a: false }, 'Enter = OK (no __button without Yes / No)');
  // an image field: its blob shown, no value
  const blob = { size: 10, type: 'image/png' };
  const pi = W.dialog({ title: 'I', fields: [{ type: 'image', id: 'pic', blob }, { type: 'date', id: 'd', label: 'd', value: '' }], buttons: { kind: 'yesNoCancel', yes: 'Yes', no: 'No' } });
  const ib = dom.byClass(root, 'ij-dialog').slice(-1)[0];
  assert.equal(dom.byTag(ib, 'img')[0].src, 'blob:fake');
  dom.doc.fire('keydown', { key: 'Enter' });
  assert.deepEqual(JSON.parse(JSON.stringify(await pi)), { d: '', __button: 'yes' });
  // a bad date is refused
  assert.equal(P.collectFields([{ type: 'date', id: 'd', label: 'd' }], { d: '30/11/2026' }).ok, false);
  assert.deepEqual(JSON.parse(JSON.stringify(P.helpTokens('a&lt;b <i>c</i><style>x</style>&#65;'))), [{ text: 'a<b ' }, { tag: 'i', close: false }, { text: 'c' }, { tag: 'i', close: true }, { text: 'A' }]);
  n++;
}

console.log('test_ij_windows_choose: ok (' + n + ' groups)');
