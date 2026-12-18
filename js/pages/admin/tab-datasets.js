/**
 * Admin SPA — Datasets tab
 * ========================
 * The original 3-column editor (list · live preview iframe · metadata form),
 * ported intact, plus a per-dataset hide/show control. Preserves the proven
 * mechanics: dirty tracking, the RACE-006 selection-generation token, the
 * orientation calibration handshake, and channel/exposure postMessage sync.
 * Saving no longer regenerates a catalog: it is derived from the metadata.json
 * files on every request (api/catalog.php).
 */

'use strict';

import {
  API_DATASETS, Utils, TimeRange, t, escHtml, apiFetch, apiFetchStatus, toast, el, deepClone, refreshIcons,
} from './shared.js';
import { setUnsaved, registerDirtyGuard, setDatasetOpener, setOpenDatasetGetter, bindTabSave } from './bus.js';
import * as Upload from './upload-manager.js';
import { moveToTrash, openTrash, fetchTrash } from './dataset-trash.js';

const PREVIEW_DEBOUNCE = 150;

// Gizmo arms, mirroring js/modules/tools/orientation-axes. The codes (R/L = ±X,
// A/P = ±Y, V/D = ±Z) are the storage keys of `orientationAxes.labels/hidden` and
// are never shown: an arm is presented by its colour and a 1/2 suffix — Red 1,
// Red 2, Green 1… — unless the operator renamed it. The panel owns the axis
// LABELS and VISIBILITY; it never computes an orientation quaternion — it asks the
// plugin running in the preview iframe and stores the answer, so the geometry has
// exactly one implementation and the operator saves the pose they were shown.
const AXIS_CODES = ['R', 'L', 'A', 'P', 'V', 'D'];
const AXIS_COLORS = { R: '#ff0000', L: '#ff0000', A: '#00ff00', P: '#00ff00', V: '#0088ff', D: '#0088ff' };
// The glyph the gizmo draws for an un-renamed arm (the plugin's lang/*.json).
const AXIS_GLYPHS = { R: 'R1', L: 'R2', A: 'G1', P: 'G2', V: 'B1', D: 'B2' };
const AXIS_NAMES = () => {
  const red = t('admin.axisRed', 'Rouge'), green = t('admin.axisGreen', 'Vert'), blue = t('admin.axisBlue', 'Bleu');
  return { R: `${red} 1`, L: `${red} 2`, A: `${green} 1`, P: `${green} 2`, V: `${blue} 1`, D: `${blue} 2` };
};
// A view preset is the arm facing the camera and the arm pointing up. The ids are
// what metadata.json stores and what the plugin resolves into a quaternion; the
// pairs mirror its ORI_VIEW_PRESETS so the option text describes the same pose.
const VIEW_PRESETS = [
  ['right', 'R', 'A'], ['left', 'L', 'A'],
  ['anterior', 'A', 'D'], ['posterior', 'P', 'D'],
  ['ventral', 'V', 'A'], ['dorsal', 'D', 'A'],
];
const ORIENTATION_REPLY_TIMEOUT = 2000;
// A preview capture renders one frame and encodes a 512 px picture: far below this.
// Past it the page is not answering (still booting, failed, or too old to know the
// request) and the button is given back.
const CAPTURE_REPLY_TIMEOUT = 8000;
// css/admpan.css hides the preview column at this width. A viewer mounted there
// would stream the dataset into a frame nobody sees, and the pose controls would
// capture a view the operator never looked at, so neither happens below it.
const PREVIEW_HIDDEN_QUERY = '(max-width: 860px)';
let _previewMq = null;

let _datasets = [];
let _current = null;
let _draft = null;
let _original = null;
let _dirty = false;
let _typeFilter = 'all';
let _searchQuery = '';
let _previewTimer = null;
let _capture = null;   // { id, timer } of the preview capture awaiting its SCREENSHOT_RESPONSE
let _captureSeq = 0;
let _selectGen = 0;
let _selectLoading = false;   // _current already names the dataset being opened, _draft still the previous one
let _draftId = null;          // id the draft was loaded for
let _deletingId = null;       // dataset whose move to the trash is in flight
let _isCalibratingOrientation = false;
let _loaded = false;
let _pendingSelect = null;
let _axesPushTimer = null;
let _formBound = false;   // the form fields currently mirror _draft (see collectForm)

let DOM = {};

function refDom() {
  DOM = {
    datasetList: el('dataset-list'),
    filterTabs: el('ds-filter-tabs'),
    listLoading: el('list-loading'),
    datasetCount: el('dataset-count'),
    datasetSearch: el('dataset-search'),
    searchClear: el('search-clear'),
    previewPlaceholder: el('preview-placeholder'),
    previewLoading: el('preview-loading'),
    previewFrameWrap: el('preview-frame-wrap'),
    previewFrame: el('preview-frame'),
    previewLabelBar: el('preview-label-bar'),
    previewLabelName: el('preview-label-name'),
    previewLabelDim: el('preview-label-dim'),
    configEmpty: el('config-empty'),
    configPanel: el('config-panel'),
    topbarName: el('topbar-name'),
    topbarType: el('topbar-type'),
    btnSave: el('btn-save'),
    btnReset: el('btn-reset'),
    btnDelete: el('btn-delete'),
    btnTrash: el('btn-open-trash'),
    trashCount: el('trash-count'),
    fName: el('f-name'),
    fStage: el('f-stage'),
    fEmbryo: el('f-embryo'),
    fDescription: el('f-description'),
    fFolder: el('f-folder'),
    fDims: el('f-dims'),
    fVoxX: el('f-vox-x'),
    fVoxY: el('f-vox-y'),
    fVoxZ: el('f-vox-z'),
    fExposure: el('f-exposure'),
    fExposureVal: el('f-exposure-val'),
    fVisible: el('f-visible'),
    visBadge: el('vis-badge'),
    visHint: el('vis-hint'),
    btnSetPreview: el('btn-set-preview'),
    btnDefineOrientation: el('btn-define-orientation'),
    fSampleSide: el('f-sample-side'),
    timeSection: el('sec-time-range'),
    timeTrack: el('f-time-track'),
    timeWindow: el('f-time-window'),
    timeStartHandle: el('f-time-start-handle'),
    timeEndHandle: el('f-time-end-handle'),
    fTimeStart: el('f-time-start'),
    fTimeEnd: el('f-time-end'),
    timeSummary: el('f-time-summary'),
    btnTimeReset: el('btn-time-reset'),
    orientationStatus: el('orientation-status'),
    orientationAxesList: el('orientation-axes-list'),
    fDefaultView: el('f-default-view'),
    btnCaptureView: el('btn-capture-view'),
    defaultViewHint: el('default-view-hint'),
    previewNarrowHint: el('preview-narrow-hint'),
    galleryDrop: el('gallery-drop'),
    galleryFile: el('gallery-file'),
    galleryGrid: el('gallery-grid'),
    galleryEmpty: el('gallery-empty'),
  };
}

// ── Dirty tracking ─────────────────────────────────────────────
// "Is there something to save?" is a question about VALUES, not about which events
// fired. The draft — form fields included — is compared against the metadata the
// editor was opened with, so anything that merely mirrors state back into this
// panel (the preview iframe echoes the channels and the exposure we pushed it the
// moment it mounts) lands as a no-op instead of a phantom unsaved change on a
// dataset nobody touched.

const num4 = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 1e4) / 1e4 : d; };
const trimmed = (v) => (v === null || v === undefined) ? '' : String(v).trim();
// Exposure round-trips through a 20..500 integer slider: compare what that slider
// can represent, or a value outside its range would read as an edit forever.
const sliderExposure = (v) => Math.max(20, Math.min(500, Math.round(num4(v, 1) * 100))) / 100;
const quatOf = (q) => {
  const a = Array.isArray(q) ? q : (q && typeof q === 'object' ? [q.x, q.y, q.z, q.w] : null);
  return (a && a.length === 4 && a.every((v) => Number.isFinite(Number(v)))) ? a.map((v) => num4(v)) : null;
};

/** The stored form of a dataset's visible time range: {start,end}, or null for the whole series. */
function timeRangeOf(meta) {
  return TimeRange.toStored(TimeRange.normalize(meta?.timeRange, meta?.dimensions?.t));
}

/** The editable state of a dataset, reduced to something two versions compare by. */
function fingerprint(meta) {
  if (!meta) return '';
  const is2d = meta.type === '2d';
  const axes = orientationCfgOf(meta);
  const view = axes.defaultView;
  return JSON.stringify({
    name: trimmed(meta.name),
    stage: trimmed(meta.stage),
    embryo: trimmed(meta.embryo),
    description: trimmed(meta.description),
    hidden: !!meta.hidden,
    voxel: is2d ? null : ['x', 'y', 'z'].map((k) => num4(meta.voxel_size?.[k], 1) || 1),
    exposure: is2d ? null : sliderExposure(meta.exposure),
    channels: (Array.isArray(meta.channels) ? meta.channels : []).map((ch) => [
      trimmed(ch?.name), trimmed(ch?.color).toLowerCase(),
      num4(ch?.min, 0), num4(ch?.max, 1), num4(ch?.gamma, 1), ch?.active !== false,
    ]),
    orientation: quatOf(meta.orientation),
    upsideDown: !!meta.upsideDown,
    timeRange: meta.type === 'live' ? timeRangeOf(meta) : null,
    orientation2d: meta.orientation2d
      ? [num4(meta.orientation2d.rotationDeg), !!meta.orientation2d.flipH] : null,
    // Fixed axis order on both sides: the stored object keeps whatever key order the
    // file had, the rebuilt one is canonical, and that difference is not an edit.
    axisLabels: AXIS_CODES.map((c) => trimmed(axes.labels[c])),
    axisHidden: AXIS_CODES.map((c) => axes.hidden.includes(c)),
    defaultView: view ? [trimmed(view.preset), quatOf(view.quaternion)] : null,
    gallery: (Array.isArray(meta.gallery) ? meta.gallery : []).map((g) => [trimmed(g?.file), trimmed(g?.caption)]),
  });
}

function setDirty(on) {
  const next = !!on;
  if (next === _dirty) return;
  _dirty = next;
  setUnsaved(next, 'datasets');
}

/** Re-evaluate against the baseline. Every edit path ends here. */
function syncDirty() {
  collectForm();
  // A calibration in progress has nothing in the draft yet — the pose is read back
  // from the gizmo on save — so the intent itself counts as an unsaved change.
  setDirty(!!_draft && !!_original
    && (_isCalibratingOrientation || fingerprint(_draft) !== fingerprint(_original)));
}

/** Baseline reset (load / save / discard): there is nothing pending, full stop. */
function clearDirty() { _dirty = false; setUnsaved(false, 'datasets'); }

/**
 * DOM → draft for the fields the form owns. Called before every comparison AND on
 * save, so what is compared is exactly what would be written.
 */
/** A voxel edge is a finite number above zero; anything else keeps the previous value. */
function positiveVoxel(raw, prev) {
  const v = Number(raw);
  if (String(raw).trim() !== '' && Number.isFinite(v) && v > 0) return v;
  return Number.isFinite(prev) && prev > 0 ? prev : 1;
}

function collectForm() {
  if (!_formBound || !_draft) return;
  _draft.name = (DOM.fName.value || '').trim() || _draft.name;
  _draft.stage = (DOM.fStage.value || '').trim();
  _draft.embryo = (DOM.fEmbryo.value || '').trim() || null;
  _draft.description = (DOM.fDescription.value || '').trim() || null;
  if (_draft.type !== '2d') {   // a photograph is calibrated by pixelSizeUm, not voxels
    _draft.voxel_size = {
      x: positiveVoxel(DOM.fVoxX.value, _draft.voxel_size?.x),
      y: positiveVoxel(DOM.fVoxY.value, _draft.voxel_size?.y),
      z: positiveVoxel(DOM.fVoxZ.value, _draft.voxel_size?.z),
    };
    if (DOM.fExposure) _draft.exposure = parseFloat(DOM.fExposure.value) / 100;
  }
  if (_draft.stage !== (_original?.stage ?? '')) _draft.stageNumeric = parseStageNumeric(_draft.stage);
}

/**
 * Drop the pending edits: the baseline metadata becomes the draft again. Used by
 * the Reset button, by the "continue without saving" answers, and by the shell when
 * the operator leaves the tab — an abandoned edit must not follow them around.
 */
function discardChanges({ repaint = true } = {}) {
  if (!_original) { clearDirty(); return; }
  if (_isCalibratingOrientation) {
    _isCalibratingOrientation = false;
    try {
      DOM.previewFrame?.contentWindow?.postMessage({ type: 'CALIBRATE_ORIENTATION_STOP' }, window.location.origin);
    } catch (_) { /* frame not mounted yet */ }
  }
  _draft = deepClone(_original);
  clearDirty();
  if (!repaint) {
    // Another dataset is being opened right now. The form still shows the abandoned
    // text, so it must not be read back into the draft until populateForm repaints
    // it — and a queued push would land in the freshly mounted preview carrying the
    // draft that was just thrown away.
    _formBound = false;
    clearTimeout(_previewTimer);
    return;
  }
  populateForm();
  schedulePreviewUpdate();
  pushOrientationAxes();
  pushOrientationBase();
}

// ── List ───────────────────────────────────────────────────────
let _listSeq = 0;
let _firstLoadPending = false;
const LIST_TIMEOUT_MS = 45000;

// The server refuses a write to a dataset that vanished (404) or whose metadata.json
// cannot be read (409); both are reported without any server wording.
function datasetWriteRefusal(status, data) {
  if (status === 404 || data?.code === 'dataset_not_found' || data?.error === 'dataset_not_found' || data?.error === 'Dataset not found') {
    toast(t('admin.toastDatasetGone', 'This dataset no longer exists. The list has been refreshed.'), 'error');
    loadDatasets();
    return true;
  }
  if (data?.code === 'metadata_unreadable' || data?.error === 'metadata_unreadable') {
    toast(t('admin.metadataUnreadable', 'The metadata file of this dataset is damaged and cannot be changed from here.'), 'error');
    return true;
  }
  return false;
}
async function loadDatasets() {
  // Answers can arrive out of order (tab activation + an import state change):
  // only the newest request may paint.
  const seq = ++_listSeq;
  const data = await apiFetch(`${API_DATASETS}?action=list`, { timeoutMs: LIST_TIMEOUT_MS });
  if (seq !== _listSeq) return;
  if (!data?.datasets) {
    if (DOM.listLoading) {
      DOM.listLoading.innerHTML =
        `<div style="padding:20px;text-align:center;font-size:12px;color:var(--adm-text-muted)">${escHtml(t('admin.loadFailed', 'Impossible de charger les datasets.'))}
          <div style="margin-top:10px"><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-list-retry>${escHtml(t('admin.retry', 'Réessayer'))}</button></div></div>`;
      DOM.listLoading.querySelector('[data-list-retry]')?.addEventListener('click', () => {
        DOM.listLoading.innerHTML = '<div class="spinner"></div>';
        loadDatasets();
      });
    } else if (_loaded) {
      toast(t('admin.loadFailed', 'Impossible de charger les datasets.'), 'error');
    }
    return;
  }
  _datasets = data.datasets;
  if (Number.isFinite(data.galleryMaxBytes) && data.galleryMaxBytes > 0) _galleryMaxBytes = data.galleryMaxBytes;
  DOM.datasetCount.textContent = _datasets.length;
  if (DOM.listLoading) DOM.listLoading.remove();
  renderList();
  _loaded = true;
  followVanishedStaging();
  if (_pendingSelect) {
    const id = _pendingSelect;
    _pendingSelect = null;
    if (_datasets.some((d) => d.id === id)) selectDataset(id);
  }
}

/**
 * Open a dataset from another tab (the import views' "Éditer" button).
 *
 * The list may not have loaded yet — switchTab mounts this tab lazily and
 * loadDatasets is async — so the request is parked and consumed as soon as the
 * rows exist. Also drops the type filter if it would hide the row, otherwise the
 * dataset opens into a list it is not visible in.
 */
export function openDataset(id) {
  if (!_loaded || !_datasets.some((d) => d.id === id)) { _pendingSelect = id; loadDatasets(); return; }
  const ds = _datasets.find((d) => d.id === id);
  if (ds && _typeFilter !== 'all' && !getFilteredDatasets().some((d) => d.id === id)) {
    _typeFilter = ds.staging ? 'staging' : 'all';
    syncFilterTabs();
    renderList();
  }
  selectDataset(id);
}

/**
 * The filter strip, generated from the canonical type list.
 *
 * A hardcoded row of chips left two of the four dataset types reachable only
 * through "Tous". Building it from Utils.DATASET_TYPES means a type can never go
 * missing again, and the chip text is the operator's own name for that type
 * (Utils.datasetTypeLabel), not a frozen i18n key. 'all', 'hidden' and 'staging'
 * are not types — they are pseudo-filters over publication and import state —
 * so they are appended after them.
 */
function renderFilterTabs() {
  if (!DOM.filterTabs) return;
  const chips = [
    { type: 'all', label: t('admin.filterAll', 'Tous') },
    ...(Utils ? Utils.DATASET_TYPES : []).map((ty) => ({ type: ty, label: Utils.datasetTypeLabel(ty) })),
    { type: 'hidden', label: t('admin.filterHidden', 'Masqués') },
    { type: 'staging', label: t('admin.filterStaging', 'Import') },
  ];
  DOM.filterTabs.innerHTML = chips.map((c) =>
    `<button class="filter-tab${c.type === _typeFilter ? ' active' : ''}" data-type="${escHtml(c.type)}" title="${escHtml(c.label)}">${escHtml(c.label)}</button>`
  ).join('');
}

function syncFilterTabs() {
  DOM.filterTabs?.querySelectorAll('.filter-tab').forEach((x) =>
    x.classList.toggle('active', x.dataset.type === _typeFilter));
}

function getFilteredDatasets() {
  return _datasets.filter((ds) => {
    let typeOk;
    if (_typeFilter === 'all') typeOk = true;
    else if (_typeFilter === 'hidden') typeOk = !!ds.hidden && !ds.staging;
    else if (_typeFilter === 'staging') typeOk = !!ds.staging;
    else typeOk = ds.type === _typeFilter && !ds.staging;
    const q = _searchQuery.toLowerCase();
    const textOk = !q || (ds.name || '').toLowerCase().includes(q) ||
      (ds.stage || '').toLowerCase().includes(q) ||
      (ds.embryo || '').toLowerCase().includes(q);
    return typeOk && textOk;
  });
}

function renderList() {
  if (!DOM.datasetList) return;
  DOM.datasetList.querySelectorAll('.dataset-item').forEach((e) => e.remove());
  const filtered = getFilteredDatasets();

  if (!filtered.length) {
    let empty = DOM.datasetList.querySelector('.list-empty');
    if (!empty) {
      empty = document.createElement('div');
      empty.className = 'list-empty';
      empty.innerHTML = `<div class="list-empty-icon">🔍</div><div class="list-empty-text">${escHtml(t('admin.noDatasetFound', 'Aucun dataset trouvé.'))}</div>`;
      DOM.datasetList.appendChild(empty);
    }
    return;
  }
  const empty = DOM.datasetList.querySelector('.list-empty');
  if (empty) empty.remove();

  filtered.forEach((ds) => {
    const item = document.createElement('div');
    item.className = 'dataset-item' + (_current?.id === ds.id ? ' selected' : '')
      + (ds.hidden ? ' is-hidden' : '') + (ds.staging ? ' is-staging' : '');
    item.dataset.id = ds.id;
    const thumbHtml = ds.thumbnail
      ? `<img class="item-thumb" src="${escHtml(ds.thumbnail)}" alt="" loading="lazy">`
      : `<div class="item-thumb-placeholder">🧬</div>`;
    const stageBadge = ds.stage ? `<span class="item-stage">${escHtml(ds.stage)}</span>` : '';
    const embryoText = ds.embryo ? `<span class="item-embryo">${escHtml(ds.embryo)}</span>` : '';
    // A staged dataset is never in the public catalog, so the generic "masqué"
    // badge would be noise; its import state is the useful signal instead.
    const hiddenBadge = (ds.hidden && !ds.staging)
      ? `<span class="item-hidden-badge" title="${escHtml(t('admin.hidden', 'Masqué'))}">${escHtml(t('admin.hiddenShort', 'masqué'))}</span>` : '';
    const stagingBadge = ds.staging ? stagingChip(ds.stagingState) : '';
    const damagedBadge = ds.metadataError
      ? `<span class="item-hidden-badge" title="${escHtml(t('admin.datasets.metadataUnreadable', 'Metadata unreadable'))}">⚠ ${escHtml(t('admin.datasets.metadataUnreadable', 'Metadata unreadable'))}</span>` : '';
    const statusClass = ds.configured ? 'configured' : 'unconfigured';
    // Per-item visibility toggle. Icon reflects current state (eye = visible,
    // eye-off = hidden); the title spells out the action. The trash control sends
    // a published dataset to the 60-day trash (a dataset still importing is
    // discarded from the Import tab, so it has none).
    const visTitle = ds.hidden ? t('admin.showDataset', 'Afficher dans l\'explorer') : t('admin.hideDataset', 'Masquer de l\'explorer');
    // Visibility is a property of PUBLICATION: a staged dataset has none to
    // toggle, so the control is omitted rather than shown broken.
    const visBtn = ds.staging ? '' :
      `<button type="button" class="item-vis-btn${ds.hidden ? ' is-off' : ''}" data-vis-btn title="${escHtml(visTitle)}" aria-label="${escHtml(visTitle)}"><i data-lucide="${ds.hidden ? 'eye-off' : 'eye'}"></i></button>`;
    const delTitle = t('admin.deleteDatasetTitle', 'Supprimer (corbeille, 60 jours)');
    const delBtn = ds.staging ? '' :
      `<button type="button" class="item-vis-btn item-del-btn" data-del-btn title="${escHtml(delTitle)}" aria-label="${escHtml(delTitle)}"><i data-lucide="trash-2"></i></button>`;
    item.innerHTML = `
      ${thumbHtml}
      <div class="item-info">
        <div class="item-name">${escHtml(ds.name)}</div>
        <div class="item-meta">${stageBadge}${embryoText}${hiddenBadge}${stagingBadge}${damagedBadge}</div>
      </div>
      ${visBtn}${delBtn}
      <span class="item-status ${statusClass}" title="${escHtml(ds.configured ? t('admin.configured', 'Configuré') : t('admin.unconfigured', 'Non configuré'))}"></span>`;
    item.addEventListener('click', () => selectDataset(ds.id));
    item.addEventListener('keydown', (e) => { if (e.key === 'Enter') selectDataset(ds.id); });
    item.setAttribute('tabindex', '0');

    const vbtn = item.querySelector('[data-vis-btn]');
    if (vbtn) {
      // Stop the row's click/Enter from selecting the dataset when toggling.
      vbtn.addEventListener('click', (e) => { e.stopPropagation(); toggleItemVisibility(ds.id, vbtn); });
      vbtn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
    }
    const dbtn = item.querySelector('[data-del-btn]');
    if (dbtn) {
      dbtn.addEventListener('click', (e) => { e.stopPropagation(); deleteDataset(ds.id, dbtn); });
      dbtn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
    }
    DOM.datasetList.appendChild(item);
  });
  refreshIcons(DOM.datasetList);
}

// ── Delete / trash ─────────────────────────────────────────────
// The dataset's folder is moved to the server-side trash (60 days, then reclaimed).
// The same name may be deleted again and again: every deletion is a separate entry.

async function refreshTrashCount() {
  if (!DOM.trashCount) return;
  const entries = await fetchTrash();
  DOM.trashCount.textContent = entries && entries.length ? String(entries.length) : '';
}

/** The editor shows nothing any more: the open dataset is gone. */
function closeEditor() {
  clearTimeout(_previewTimer);
  clearTimeout(_axesPushTimer);
  cancelCapture();
  // A selection or a gallery upload still in flight belongs to the dataset that left.
  ++_selectGen;
  _selectLoading = false;
  _draftId = null;
  _isCalibratingOrientation = false;
  _formBound = false;
  _current = null; _draft = null; _original = null;
  clearDirty();
  showPreviewPending();
  DOM.previewFrame.src = 'about:blank';   // stop the viewer streaming a dataset that left
  DOM.configPanel.style.display = 'none';
  DOM.configEmpty.style.display = '';
}

async function deleteDataset(id, btn) {
  const ds = _datasets.find((d) => d.id === id);
  if (!ds || ds.staging) return;
  const isOpen = _current?.id === id;
  // Unsaved edits of the dataset about to leave are moot, but say so before dropping them.
  if (isOpen && _dirty && !confirm(t('admin.confirmDiscard', 'Modifications non sauvegardées. Continuer sans sauvegarder ?'))) return;
  if (btn) btn.disabled = true;
  if (isOpen) _deletingId = id;
  let ok;
  try { ok = await moveToTrash(ds); } finally { if (_deletingId === id) _deletingId = null; }
  if (!ok) { if (btn) btn.disabled = false; return; }
  // The operator may have opened another dataset while the folder moved.
  if (_current?.id === id) closeEditor();
  await loadDatasets();
  refreshTrashCount();
}

function deleteCurrent() {
  if (_current && !_current.staging && !_selectLoading) deleteDataset(_current.id, DOM.btnDelete);
}

// ── Datasets still being imported ──────────────────────────────
// A staged dataset (id "staging:<type>/<folder>") is listed here alongside the
// published ones so the operator edits ONE list. What changes is what they can
// do with it, which is exactly what the state says:
//   uploading — mount prerequisites still missing: visible, not editable
//   editable  — coarse LOD in: openable at low resolution, fully editable while
//               the rest streams in (the point of the whole tiering scheme)
//   staged    — complete and verified, awaiting publication
//   stalled   — interrupted; re-drop the folder in the Import tab to resume

const STAGING_LABELS = () => ({
  uploading: { label: t('upl.stUploading', 'Envoi — non éditable'), icon: 'loader',
               hint: t('upl.hintUploading', 'Les fichiers indispensables à l\'ouverture ne sont pas encore tous arrivés.') },
  editable:  { label: t('upl.stEditable', 'Envoi — éditable'), icon: 'pencil',
               hint: t('upl.hintEditable', 'Ouvrable en basse résolution : vous pouvez déjà le renommer, régler les canaux et définir la preview pendant que le reste arrive.') },
  staged:    { label: t('upl.stStaged', 'Envoyé — à publier'), icon: 'package-check',
               hint: t('upl.hintStaged', 'Transfert complet et intégrité vérifiée. Publiez-le pour le déplacer vers les datasets publiés.') },
  stalled:   { label: t('upl.stStalled', 'Interrompu'), icon: 'alert-triangle',
               hint: t('upl.hintStalled', 'Reglissez le même dossier pour reprendre là où le transfert s\'est arrêté.') },
});

let _importSig = '';

function onImportChange(s) {
  if (!_loaded) return;
  const sig = [...s.datasets, ...(s.staged || [])]
    .map((d) => `${d.key}:${d.state}`).sort().join('|');
  if (sig === _importSig) return;
  _importSig = sig;
  loadDatasets().then(() => {
    // Keep an open editor honest: a dataset that just became editable must
    // unlock its form, and one that finished must drop the "not editable" banner.
    if (!_current?.id?.startsWith('staging:')) return;
    const fresh = _datasets.find((d) => d.id === _current.id);
    if (!fresh || !_draft) return;
    if (_draft.stagingState === fresh.stagingState) return;
    _draft.stagingState = fresh.stagingState;
    if (_original) _original.stagingState = fresh.stagingState;
    applyStagingChrome(_draft);
    if (isStagingEditable(_draft) && !DOM.previewFrame.getAttribute('src')) mountPreview(_current);
  });
}

/**
 * The staged dataset open in the editor left the list: it was published (from the
 * dock or the Import tab) or discarded. Its staging id addresses nothing any more —
 * every save, visibility or gallery call would be refused and the preview would
 * keep streaming through a proxy whose journal is gone — so the editor follows the
 * published copy, or closes. Pending edits are not carried over: the published
 * metadata.json is the staged one as the server normalised it, and the dock asks
 * before publishing a dataset that has unsaved edits open.
 */
function followVanishedStaging() {
  const openId = _current?.id;
  if (typeof openId !== 'string' || !openId.startsWith('staging:')) return;
  if (_datasets.some((d) => d.id === openId)) return;
  const publishedId = openId.slice('staging:'.length);
  const published = _datasets.some((d) => d.id === publishedId && !d.staging);
  closeEditor();
  if (published) openDataset(publishedId);
}

function stagingChip(state) {
  const info = STAGING_LABELS()[state];
  if (!info) return '';
  return `<span class="ds-staging-badge is-${escHtml(state)}">${escHtml(info.label)}</span>`;
}

function isStagingEditable(meta) {
  if (!meta?.staging) return true;
  return meta.stagingState === 'editable' || meta.stagingState === 'staged';
}

/** Banner + form gating for the dataset currently open in the editor. */
function applyStagingChrome(meta) {
  const panel = DOM.configPanel;
  if (!panel) return;
  if (DOM.btnDelete) DOM.btnDelete.style.display = meta?.staging ? 'none' : '';
  let banner = panel.querySelector('.ds-staging-banner');

  if (!meta?.staging) {
    if (banner) banner.remove();
    setFormEnabled(true);
    return;
  }
  const info = STAGING_LABELS()[meta.stagingState] || STAGING_LABELS().uploading;
  if (!banner) {
    banner = document.createElement('div');
    banner.className = 'ds-staging-banner';
    panel.insertBefore(banner, panel.firstChild);
  }
  banner.className = `ds-staging-banner is-${meta.stagingState}`;
  banner.innerHTML = `<i data-lucide="${info.icon}"></i><div><strong>${escHtml(info.label)}</strong><br>${escHtml(info.hint)}</div>`;
  refreshIcons(banner);
  setFormEnabled(isStagingEditable(meta));
}

function setFormEnabled(on) {
  [DOM.fName, DOM.fStage, DOM.fEmbryo, DOM.fDescription, DOM.fVoxX, DOM.fVoxY, DOM.fVoxZ,
   DOM.fExposure, DOM.btnSave, DOM.btnReset, DOM.btnSetPreview, DOM.btnDefineOrientation,
   DOM.fDefaultView, DOM.btnCaptureView]
    .forEach((e) => { if (e) e.disabled = !on; });
  DOM.orientationAxesList?.querySelectorAll('input').forEach((e) => { e.disabled = !on; });
  DOM.fSampleSide?.querySelectorAll('input').forEach((e) => { e.disabled = !on; });
  [DOM.fTimeStart, DOM.fTimeEnd, DOM.btnTimeReset].forEach((e) => { if (e) e.disabled = !on; });
  DOM.timeTrack?.classList.toggle('is-disabled', !on);
  // Visibility belongs to publication — never offered for a staged dataset.
  if (DOM.fVisible) DOM.fVisible.disabled = !on || !!_draft?.staging;
  applyPreviewGate();
  renderGallery();   // the drop zone follows the same gate
}

function previewHidden() { return !!_previewMq?.matches; }

/**
 * The controls that act on the live preview: calibrating the frame and capturing
 * or posing a default view. The sample side and the axis names stay editable —
 * they are stored metadata, and their push to the preview is a no-op without one.
 * Choosing "none" as the default view only clears the stored pose, so it stays too.
 */
function applyPreviewGate() {
  const blind = previewHidden();
  const editable = !!_draft && isStagingEditable(_draft);
  [DOM.btnDefineOrientation, DOM.btnCaptureView].forEach((b) => { if (b) b.disabled = !editable || blind; });
  DOM.fDefaultView?.querySelectorAll('option').forEach((o) => { o.disabled = blind && o.value !== 'none'; });
  if (DOM.previewNarrowHint) DOM.previewNarrowHint.style.display = blind ? '' : 'none';
}

function dimsLabel(m) {
  const d = m.dimensions || {};
  if (!d.x) return '—';
  if (m.type === '2d') {
    const px = m.pixelSizeUm?.x;
    return `${d.x} × ${d.y} px · ${px ? `${px.toFixed(3)} µm/px` : t('2d.uncalibrated', 'non calibré')}`;
  }
  return `${d.x} × ${d.y} × ${d.z} px · ${t('admin.dimsChannels', `${d.c} canal(ux)`, { count: d.c })}`;
}

// Calibration and exposure only mean something for a volume. Orientation is
// kept for a photograph — as a rotation + mirror, without the 3D axes editor.
function toggleVolumeSections(on) {
  [DOM.fVoxX, DOM.fExposure].forEach((el) => {
    const section = el?.closest('.config-section');
    if (section) section.style.display = on ? '' : 'none';
  });
  [DOM.orientationAxesList, DOM.fDefaultView].forEach((el) => {
    const field = el?.closest('.config-field');
    if (field) field.style.display = on ? '' : 'none';
  });
  const title = DOM.btnDefineOrientation?.closest('.config-section')?.querySelector('.config-section-title');
  if (title) title.textContent = on ? t('admin.secOrientation', 'Orientation 3D') : t('admin.secOrientation2d', 'Orientation');
}

// ── Validation (Rule 1.4) ──────────────────────────────────────
function validateDatasetMeta(meta) {
  if (!meta || typeof meta !== 'object') return t('admin.reasonEmpty', 'réponse vide');
  if (typeof meta.id !== 'string' || !meta.id) return t('admin.reasonNoId', 'identifiant manquant');
  if (!Utils?.isDatasetType(meta.type)) return t('admin.reasonBadType', 'type invalide');
  const d = meta.dimensions;
  if (!d || typeof d !== 'object') return t('admin.reasonNoDims', 'dimensions manquantes');
  const dimOk = ['x', 'y', 'z', 'c'].every((k) => Number.isFinite(d[k]) && d[k] > 0);
  if (!dimOk) return t('admin.reasonBadDims', 'dimensions invalides');
  if (meta.type === '2d') return validate2dMeta(meta);
  if (!Array.isArray(meta.channels) || meta.channels.length === 0) return t('admin.reasonNoChannels', 'canaux manquants');
  return null;
}

// A '2d' dataset is one photograph: it mounts from its `image` block, not from channels.
function validate2dMeta(meta) {
  const img = meta.image;
  if (!img || typeof img !== 'object') return t('admin.reasonNoImage', 'bloc image manquant');
  const sizeOk = ['width', 'height'].every((k) => Number.isFinite(img[k]) && img[k] > 0);
  const filesOk = img.native === 'image.webp' && img.preview === 'preview.webp';
  return sizeOk && filesOk ? null : t('admin.reasonBadImage', 'bloc image invalide');
}

async function selectDataset(id) {
  let discarded = false;
  if (_dirty) {
    if (!confirm(t('admin.confirmDiscard', 'Modifications non sauvegardées. Continuer sans sauvegarder ?'))) return;
    discardChanges({ repaint: false });
    discarded = true;
  }
  // The form still shows the dataset being left: stop reading it into the draft
  // until populateForm has repainted it for the one being opened.
  _formBound = false;
  const myGen = ++_selectGen;   // RACE-006
  cancelCapture();
  _selectLoading = true;
  // A still-loading _current is not what the form shows: the draft's own dataset is.
  const previous = (_draftId && _current?.id !== _draftId)
    ? (_datasets.find((d) => d.id === _draftId) || null) : _current;
  _current = _datasets.find((ds) => ds.id === id) || null;
  if (!_current) { _selectLoading = false; abortSelection(previous, discarded); return; }
  highlightSelected(id);

  if (_current.metadataError) {
    _selectLoading = false;
    toast(t('admin.metadataUnreadable', 'The metadata file of this dataset is damaged and cannot be changed from here.'), 'error');
    abortSelection(previous, discarded);
    return;
  }
  const meta = await apiFetch(`${API_DATASETS}?action=get&id=${encodeURIComponent(id)}`, { timeoutMs: LIST_TIMEOUT_MS });
  if (myGen !== _selectGen) return;
  _selectLoading = false;
  if (!meta) {
    toast(t('admin.loadDatasetFailed', 'Impossible de charger le dataset.'), 'error');
    abortSelection(previous, discarded);
    return;
  }
  if (meta.error) {
    toast(t('admin.loadDatasetFailed', 'Impossible de charger le dataset.'), 'error');
    abortSelection(previous, discarded);
    return;
  }
  const invalid = validateDatasetMeta(meta);
  if (invalid) {
    toast(t('admin.malformedRejected', `Dataset malformé, montage refusé (${invalid}).`, { reason: invalid }), 'error');
    abortSelection(previous, discarded);
    return;
  }

  // A photograph carries no channels: fabricating three from dimensions.c would
  // be written back on save and turn it into something the page cannot read.
  meta.channels = meta.type === '2d' ? [] : normaliseChannels(meta.channels, meta.dimensions?.c || 0);
  // Preserve the list-level hidden flag if the metadata doesn't carry it yet.
  if (meta.hidden === undefined) meta.hidden = !!_current.hidden;
  // Always posted as a boolean: the backends MERGE the payload, so switching the
  // sample back to "right side up" must be an explicit false, not an absent key.
  meta.upsideDown = meta.upsideDown === true;
  // Same rule for the time window: clearing it must reach the file as an explicit null.
  if (meta.type === 'live') meta.timeRange = timeRangeOf(meta);
  _draft = deepClone(meta);
  _original = deepClone(meta);
  _draftId = _current.id;
  clearDirty();
  // A dataset whose coarse LOD has not landed yet cannot be mounted: pointing the
  // preview iframe at it would only produce a failed manifest fetch and an error
  // banner inside the frame. Show the placeholder until it becomes openable.
  if (isStagingEditable(meta)) mountPreview(_current);
  else showPreviewPending();
  populateForm();
  DOM.configEmpty.style.display = 'none';
  DOM.configPanel.style.display = 'flex';
  applyStagingChrome(meta);
}

/**
 * Nothing was mounted: fall back to the dataset still on screen rather than leaving
 * the editor — and therefore a save — pointed at one that could not be opened.
 */
function abortSelection(previous, discarded = false) {
  _current = previous;
  if (!previous) return;
  highlightSelected(previous.id);
  if (discarded && _draft) {
    // The discard left the form showing the abandoned edits: repaint it from the
    // restored draft before it can be read back.
    populateForm();
    schedulePreviewUpdate();
    pushOrientationAxes();
    pushOrientationBase();
    return;
  }
  _formBound = !!_draft;
}

function highlightSelected(id) {
  DOM.datasetList?.querySelectorAll('.dataset-item').forEach((e) =>
    e.classList.toggle('selected', e.dataset.id === id));
}

function showPreviewPending() {
  DOM.previewFrame.removeAttribute('src');
  DOM.previewLoading.style.display = 'none';
  DOM.previewFrameWrap.style.display = 'none';
  DOM.previewLabelBar.style.display = 'none';
  DOM.previewPlaceholder.style.display = 'flex';
}

function normaliseChannels(channels, count) {
  const DEFAULT_COLORS = ['#00FF66', '#FF3DFF', '#2F6BFF', '#FF3030'];
  const n = Math.max(count || 0, Array.isArray(channels) ? channels.length : 0, 1);
  return Array.from({ length: n }, (_, i) => {
    const raw = Array.isArray(channels) ? channels[i] : null;
    if (raw && typeof raw === 'object') {
      return {
        name: raw.name ?? `Canal ${i + 1}`,
        color: raw.color ?? DEFAULT_COLORS[i % 4],
        min: raw.min ?? 0.0, max: raw.max ?? 1.0, gamma: raw.gamma ?? 1.0,
        active: raw.active ?? true,
      };
    }
    return { name: typeof raw === 'string' ? raw : `Canal ${i + 1}`, color: DEFAULT_COLORS[i % 4], min: 0, max: 1, gamma: 1, active: true };
  });
}

// ── Preview ────────────────────────────────────────────────────
/** Mount the viewer for `ds`, unless the preview column is hidden at this width. */
function mountPreview(ds) {
  if (previewHidden()) { stopPreview(); return; }
  loadPreview(ds);
}

/** Unload whatever the frame holds (a hidden iframe keeps running its viewer). */
function stopPreview() {
  cancelCapture();
  const src = DOM.previewFrame.getAttribute('src');
  showPreviewPending();
  if (src && src !== 'about:blank') DOM.previewFrame.src = 'about:blank';
}

/** The window crossed the width at which the preview column is hidden. */
function onPreviewVisibilityChange() {
  if (previewHidden()) {
    if (_isCalibratingOrientation) {
      // The gizmo the operator was dragging is going away with the frame.
      _isCalibratingOrientation = false;
      paintOrientationControls(false);
      syncDirty();
      toast(t('admin.previewNeedsWideScreen',
        'Élargissez la fenêtre pour afficher l\'aperçu : le repère et la vue par défaut se définissent en regardant le volume.'), 'warning');
    }
    stopPreview();
  } else if (_current && _draft && isStagingEditable(_draft)) {
    loadPreview(_current);
  }
  applyPreviewGate();
}

function loadPreview(ds) {
  cancelCapture();   // the page asked is being replaced: its answer would describe another dataset
  DOM.previewPlaceholder.style.display = 'none';
  DOM.previewLabelBar.style.display = 'none';
  DOM.previewFrameWrap.style.display = 'none';
  DOM.previewLoading.style.display = 'flex';
  const viewerId = ds.folderName || (ds.id.includes('/') ? ds.id.split('/').pop() : ds.id);
  // `path` is what the viewer turns into DATA_WEB/<path> (or a staging blob
  // proxy) for every byte it fetches; `id` is the record. They carry the same
  // string, so say which meaning is wanted here.
  const page = Utils ? Utils.datasetPage(ds) : 'viewer.html';
  DOM.previewFrame.src = `${page}?id=${encodeURIComponent(viewerId)}&path=${encodeURIComponent(ds.path || ds.id)}&mode=admin&hideHeader=true`;
}

function schedulePreviewUpdate() {
  clearTimeout(_previewTimer);
  _previewTimer = setTimeout(pushPreviewUpdate, PREVIEW_DEBOUNCE);
}
function pushPreviewUpdate() {
  if (!_draft?.channels || !DOM.previewFrame.contentWindow) return;
  try {
    DOM.previewFrame.contentWindow.postMessage({
      type: 'APPLY_WORKSPACE_STATE',
      state: {
        channels: _draft.channels.map((ch) => ({ active: ch.active, color: ch.color, min: ch.min, max: ch.max, gamma: ch.gamma })),
        exposure: _draft.exposure ?? 1.0,
      },
    }, window.location.origin);
  } catch (_) { /* cross-origin guard */ }
}

// ── Form ───────────────────────────────────────────────────────
function populateForm() {
  const m = _draft, ds = _current;
  DOM.topbarName.textContent = m.name || ds.folderName || ds.id;
  // The operator's own name for the type, never the raw id — the id is already
  // the first segment of the dataset id printed right next to it.
  DOM.topbarType.textContent = `${(Utils ? Utils.datasetTypeLabel(m.type) : m.type) || ''} · ${ds.id}`;
  DOM.fName.value = m.name || '';
  DOM.fStage.value = m.stage || '';
  DOM.fEmbryo.value = m.embryo || '';
  DOM.fDescription.value = m.description || '';
  [DOM.fName, DOM.fStage, DOM.fEmbryo, DOM.fDescription, DOM.fVoxX, DOM.fVoxY, DOM.fVoxZ]
    .forEach((el) => { if (el && el.getAttribute('aria-invalid') === 'true') el.setAttribute('aria-invalid', 'false'); });
  DOM.fFolder.textContent = ds.folderName || ds.id;
  const d = m.dimensions || {};
  DOM.fDims.textContent = dimsLabel(m);
  toggleVolumeSections(m.type !== '2d');
  const vs = m.voxel_size || {};
  DOM.fVoxX.value = vs.x ?? '';
  DOM.fVoxY.value = vs.y ?? '';
  DOM.fVoxZ.value = vs.z ?? '';
  if (DOM.fExposure) {
    const exp = m.exposure ?? 1.0;
    DOM.fExposure.value = Math.max(20, Math.min(500, Math.round(exp * 100)));
    if (DOM.fExposureVal) DOM.fExposureVal.textContent = `${exp.toFixed(2)}×`;
  }
  updateVisibilityUI();
  _isCalibratingOrientation = false;
  paintOrientationControls(false);
  renderSampleSide();
  renderTimeRange();
  renderOrientationAxes();
  renderDefaultView();
  renderGallery();
  ensureGalleryThumbs();
  _formBound = true;
}

/** The calibration button and its status line, for a calibration running or not. */
function paintOrientationControls(calibrating) {
  const btn = DOM.btnDefineOrientation;
  if (btn) {
    btn.classList.toggle('adm-btn-accent', !!calibrating);
    btn.classList.toggle('adm-btn-ghost', !calibrating);
    btn.innerHTML = calibrating
      ? t('admin.cancelOrientation', '❌ Annuler l\'orientation')
      : t('admin.defineOrientation', '🧭 Définir l\'orientation');
  }
  if (!DOM.orientationStatus) return;
  if (calibrating) {
    DOM.orientationStatus.textContent = t('admin.orientationAdjustHint', 'Ajustez l\'embryon sur les axes (puis sauvegardez)…');
  } else {
    DOM.orientationStatus.textContent = (_draft?.orientation || _draft?.orientation2d)
      ? t('admin.orientationSet', 'Orientation définie ✓')
      : t('admin.noOrientation', '(Aucune orientation définie)');
  }
}

// ── Sample side ────────────────────────────────────────────────
function renderSampleSide() {
  const on = !!_draft?.upsideDown;
  DOM.fSampleSide?.querySelectorAll('input').forEach((r) => { r.checked = (r.value === '1') === on; });
}

/**
 * The sample-side switch, live on the preview: the core lays the volume flat with
 * the face the switch names as the top toward the camera — what the z-stack
 * browser will show — so the operator picks the side by looking at that face.
 * Nothing comes back to store: the calibration maps file axes to anatomy and a
 * default view is a pose of the anatomy, and neither depends on which side is up.
 */
function pushSampleSide() {
  const win = DOM.previewFrame?.contentWindow;
  if (!win || !_draft) return;
  try {
    win.postMessage({ type: 'SET_SAMPLE_UPSIDE_DOWN', value: !!_draft.upsideDown }, window.location.origin);
  } catch (_) { /* cross-origin guard */ }
}

// ── Visible time range ─────────────────────────────────────────
// A window over the timeline of a timelapse, stored as metadata.timeRange {start,end}
// (0-based, inclusive, the indices the viewer's own counter prints). It never cuts
// the acquisition: the bricks, dimensions.t and the download/ folder stay whole.

/** The window being edited, whole series when none is stored. */
function currentTimeRange() {
  return TimeRange.normalize(_draft?.timeRange, _draft?.dimensions?.t);
}

function renderTimeRange() {
  const live = _draft?.type === 'live';
  if (DOM.timeSection) DOM.timeSection.style.display = live ? '' : 'none';
  if (!live || !DOM.timeTrack) return;
  const r = currentTimeRange();
  const span = Math.max(1, r.total - 1);
  const pct = (f) => `${(f / span) * 100}%`;
  DOM.timeStartHandle.style.left = pct(r.start);
  DOM.timeEndHandle.style.left = pct(r.end);
  DOM.timeWindow.style.left = pct(r.start);
  DOM.timeWindow.style.width = `${((r.end - r.start) / span) * 100}%`;
  [[DOM.timeStartHandle, r.start], [DOM.timeEndHandle, r.end]].forEach(([h, v]) => {
    h.setAttribute('aria-valuemin', '0');
    h.setAttribute('aria-valuemax', String(r.total - 1));
    h.setAttribute('aria-valuenow', String(v));
  });
  [[DOM.fTimeStart, r.start], [DOM.fTimeEnd, r.end]].forEach(([input, v]) => {
    input.max = String(r.total - 1);
    // Never rewrite a field the operator is typing in (an empty box mid-edit).
    if (document.activeElement !== input) input.value = String(v);
  });
  DOM.timeSummary.textContent = r.active
    ? t('admin.timeRangeSummary', 'Images {start} → {end} · {count} points de temps visibles sur {total}',
      { start: r.start, end: r.end, count: r.count, total: r.total })
    : t('admin.timeRangeFull', 'Toute la série est visible ({total} points de temps)', { total: r.total });
  if (DOM.btnTimeReset) DOM.btnTimeReset.style.display = r.active ? '' : 'none';
}

/**
 * Move the window. `moved` names the edge the operator touched: it is the frame the
 * preview shows, so the operator sees what a visitor will land on. An edge cannot cross
 * the other one — a one-frame window is allowed, an inverted one is not.
 */
function setTimeRange(start, end, moved) {
  if (!_draft || _draft.type !== 'live') return;
  const total = TimeRange.normalize(null, _draft.dimensions?.t).total;
  const clampIdx = (v) => Math.max(0, Math.min(total - 1, Math.round(Number(v))));
  let s = Number.isFinite(Number(start)) ? clampIdx(start) : currentTimeRange().start;
  let e = Number.isFinite(Number(end)) ? clampIdx(end) : currentTimeRange().end;
  if (moved === 'start' && s > e) s = e;
  if (moved === 'end' && e < s) e = s;
  if (s > e) [s, e] = [e, s];
  _draft.timeRange = TimeRange.toStored(TimeRange.normalize({ start: s, end: e }, total));
  renderTimeRange();
  syncDirty();
  if (moved) pushTimepoint(moved === 'start' ? s : e);
}

/** Show a frame in the preview (admin preview only: the viewer ignores it elsewhere). */
function pushTimepoint(frame) {
  const win = DOM.previewFrame?.contentWindow;
  if (!win) return;
  try {
    win.postMessage({ type: 'SET_TIMEPOINT', value: frame }, window.location.origin);
  } catch (_) { /* cross-origin guard */ }
}

function bindTimeRange() {
  const track = DOM.timeTrack;
  if (!track) return;
  const total = () => TimeRange.normalize(null, _draft?.dimensions?.t).total;
  const frameAtX = (clientX) => {
    const rect = track.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(p * (total() - 1));
  };
  const apply = (which, frame) => {
    const r = currentTimeRange();
    if (which === 'start') setTimeRange(frame, r.end, 'start'); else setTimeRange(r.start, frame, 'end');
  };

  let drag = null;   // { which, pointerId, handle }
  const begin = (which, e) => {
    if (e.button > 0 || !_draft) return;
    e.preventDefault();
    const handle = which === 'start' ? DOM.timeStartHandle : DOM.timeEndHandle;
    drag = { which, pointerId: e.pointerId, handle };
    handle.classList.add('is-dragging');
    try { track.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
  };
  const nearest = (frame) => {
    const r = currentTimeRange();
    return Math.abs(frame - r.start) <= Math.abs(frame - r.end) ? 'start' : 'end';
  };
  DOM.timeStartHandle.addEventListener('pointerdown', (e) => { e.stopPropagation(); begin('start', e); });
  DOM.timeEndHandle.addEventListener('pointerdown', (e) => { e.stopPropagation(); begin('end', e); });
  // A press on the bare track grabs the nearer edge and moves it there — on a tie the
  // side the press is on decides, so two edges stacked on one frame stay separable.
  track.addEventListener('pointerdown', (e) => {
    if (!_draft) return;
    const frame = frameAtX(e.clientX);
    const r = currentTimeRange();
    const which = r.start === r.end ? (frame < r.start ? 'start' : 'end') : nearest(frame);
    begin(which, e);
    if (drag) apply(which, frame);
  });
  track.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    apply(drag.which, frameAtX(e.clientX));
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.handle.classList.remove('is-dragging');
    try { track.releasePointerCapture(e.pointerId); } catch (_) { /* already released */ }
    drag = null;
  };
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);

  // ARIA slider keys, per handle.
  [['start', DOM.timeStartHandle], ['end', DOM.timeEndHandle]].forEach(([which, handle]) => {
    handle.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !_draft) return;
      const r = currentTimeRange();
      const cur = which === 'start' ? r.start : r.end;
      const next = {
        ArrowLeft: cur - 1, ArrowDown: cur - 1, ArrowRight: cur + 1, ArrowUp: cur + 1,
        PageDown: cur - 10, PageUp: cur + 10, Home: 0, End: total() - 1,
      }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      apply(which, next);
    });
  });

  // Typed values: applied once the box holds a whole number, normalised on blur.
  [['start', DOM.fTimeStart], ['end', DOM.fTimeEnd]].forEach(([which, input]) => {
    input.addEventListener('input', () => {
      if (input.value.trim() === '' || !Number.isInteger(Number(input.value))) return;
      apply(which, Number(input.value));
    });
    input.addEventListener('change', () => { renderTimeRange(); });
  });

  DOM.btnTimeReset?.addEventListener('click', () => {
    const n = total();
    setTimeRange(0, n - 1, null);
    pushTimepoint(0);
  });
}

// ── Orientation editor ─────────────────────────────────────────
// Shape stored in metadata.json:
//   orientationAxes: { labels:{A:"…"}, hidden:["D"], defaultView:{preset, quaternion} }
// `quaternion` is the anatomical-frame pose (see the plugin header) — the viewer
// composes it with the calibration on load, so refining the calibration later
// leaves the default view meaning the same thing.
function orientationCfgOf(meta) {
  const c = (meta && meta.orientationAxes) || {};
  return {
    labels: (c.labels && typeof c.labels === 'object' && !Array.isArray(c.labels)) ? c.labels : {},
    hidden: Array.isArray(c.hidden) ? c.hidden.filter((x) => AXIS_CODES.includes(x)) : [],
    defaultView: (c.defaultView && typeof c.defaultView === 'object') ? c.defaultView : null,
  };
}

function readOrientationCfg() { return orientationCfgOf(_draft); }

function writeOrientationCfg(patch) {
  if (!_draft) return;
  const next = { ...readOrientationCfg(), ...patch };
  const clean = {};
  const labels = {};
  for (const code of AXIS_CODES) {
    const v = typeof next.labels[code] === 'string' ? next.labels[code].trim() : '';
    if (v) labels[code] = v;                       // an empty rename means "keep the glyph"
  }
  if (Object.keys(labels).length) clean.labels = labels;
  const hidden = AXIS_CODES.filter((c) => next.hidden.includes(c));
  if (hidden.length) clean.hidden = hidden;
  if (next.defaultView && Array.isArray(next.defaultView.quaternion)) clean.defaultView = next.defaultView;
  // Written even when empty (as null rather than dropped): the Python backend MERGES
  // the posted metadata into the existing file, so clearing a setting has to be an
  // explicit erasure — an absent key would leave the old value in place.
  _draft.orientationAxes = Object.keys(clean).length ? clean : null;
  syncDirty();
}

/** What the operator calls an arm: their rename, else the colour + suffix default. */
function axisDisplayName(code, cfg = readOrientationCfg()) {
  const custom = typeof cfg.labels[code] === 'string' ? cfg.labels[code].trim() : '';
  return custom || AXIS_NAMES()[code];
}

function renderOrientationAxes() {
  if (!DOM.orientationAxesList) return;
  const cfg = readOrientationCfg();
  const names = AXIS_NAMES();
  DOM.orientationAxesList.innerHTML = AXIS_CODES.map((code) => {
    const shown = !cfg.hidden.includes(code);
    const label = typeof cfg.labels[code] === 'string' ? cfg.labels[code] : '';
    return `<div class="ori-axis">
      <label class="ori-axis-show">
        <input type="checkbox" data-axis-show="${code}"${shown ? ' checked' : ''}>
        <span class="ori-axis-dot" style="background:${AXIS_COLORS[code]}"></span>
        <span class="ori-axis-name">${escHtml(names[code])} (${AXIS_GLYPHS[code]})</span>
      </label>
      <input class="config-input ori-axis-label" type="text" maxlength="12"
             data-axis-label="${code}" value="${escHtml(label)}" placeholder="${AXIS_GLYPHS[code]}">
    </div>`;
  }).join('');
}

function renderDefaultView() {
  const cfg = readOrientationCfg();
  if (DOM.fDefaultView) {
    const current = cfg.defaultView ? (cfg.defaultView.preset || 'custom') : 'none';
    // The presets quote the arms by the names the operator sees in the list above,
    // renames included, so the two controls always speak the same nomenclature.
    const presetLabel = (face, up) => {
      const names = { face: axisDisplayName(face, cfg), up: axisDisplayName(up, cfg) };
      return t('admin.viewPreset', `${names.face} face à la caméra, ${names.up} en haut`, names);
    };
    DOM.fDefaultView.innerHTML =
      `<option value="none">${escHtml(t('admin.viewNone', 'Aucune — orientation brute du volume'))}</option>`
      + VIEW_PRESETS.map(([id, face, up]) => `<option value="${id}">${escHtml(presetLabel(face, up))}</option>`).join('')
      + `<option value="custom">${escHtml(t('admin.viewCustom', 'Personnalisée (vue capturée)'))}</option>`;
    DOM.fDefaultView.value = current;
    if (previewHidden()) DOM.fDefaultView.querySelectorAll('option').forEach((o) => { o.disabled = o.value !== 'none'; });
  }
  if (DOM.defaultViewHint) {
    DOM.defaultViewHint.textContent = cfg.defaultView
      ? t('admin.defaultViewSet', 'Le dataset s\'ouvrira directement dans cette vue, sans afficher les axes.')
      : t('admin.defaultViewNone', 'Le dataset s\'ouvre dans l\'orientation brute du volume.');
  }
}

function pushOrientationAxes() {
  const cfg = readOrientationCfg();
  try {
    DOM.previewFrame?.contentWindow?.postMessage(
      { type: 'SET_ORIENTATION_AXES', value: { labels: cfg.labels, hidden: cfg.hidden } },
      window.location.origin);
  } catch (_) { /* cross-origin guard */ }
}

/**
 * The preview booted from the SAVED calibration (Q_base) and keeps it until told
 * otherwise. A custom default view is captured as Q_cube · Q_base⁻¹ there, so once
 * the draft's calibration changes (Define orientation → Save, or a discarded draft)
 * the preview must read the draft's Q_base, or the stored view is posed wrong.
 */
function pushOrientationBase() {
  const win = DOM.previewFrame?.contentWindow;
  if (!win || !_draft) return;
  try {
    win.postMessage({ type: 'SET_ORIENTATION_BASE', quaternion: _draft.orientation || null }, window.location.origin);
  } catch (_) { /* cross-origin guard */ }
}

/**
 * Ask the plugin in the preview iframe to resolve a default view, then store what
 * it hands back. `message` is either APPLY_ORIENTATION_VIEW (pose the volume in a
 * named preset) or GET_ORIENTATION_VIEW (capture the pose the operator built).
 */
function requestOrientationView(message) {
  if (previewHidden()) {
    toast(t('admin.previewNeedsWideScreen',
      'Élargissez la fenêtre pour afficher l\'aperçu : le repère et la vue par défaut se définissent en regardant le volume.'), 'warning');
    renderDefaultView();
    return;
  }
  // The volume is being aligned on the axes: its pose is a calibration in progress,
  // and a preset would move it out from under the operator.
  if (_isCalibratingOrientation) {
    toast(t('admin.viewDuringCalibration',
      'Terminez d’abord la définition de l’orientation (Sauvegarder), puis choisissez la vue par défaut.'), 'warning');
    renderDefaultView();
    return;
  }
  const win = DOM.previewFrame?.contentWindow;
  if (!win) return;
  const settle = () => { window.removeEventListener('message', onReply); clearTimeout(timer); };
  const onReply = (e) => {
    if (e.origin !== window.location.origin || e.data?.type !== 'ORIENTATION_VIEW_RESULT') return;
    if (DOM.previewFrame?.contentWindow && e.source !== DOM.previewFrame.contentWindow) return;
    settle();
    if (e.data.reason === 'calibrating') {
      toast(t('admin.viewDuringCalibration',
        'Terminez d’abord la définition de l’orientation (Sauvegarder), puis choisissez la vue par défaut.'), 'warning');
      renderDefaultView();
      return;
    }
    const q = e.data.quaternion;
    if (!Array.isArray(q) || q.length !== 4 || !q.every(Number.isFinite)) {
      toast(t('admin.viewCaptureFailed', 'Vue par défaut non définie : le volume n\'est pas encore prêt.'), 'error');
      renderDefaultView();
      return;
    }
    writeOrientationCfg({ defaultView: { preset: e.data.preset || 'custom', quaternion: q } });
    renderDefaultView();
    toast(t('admin.viewCaptured', 'Vue par défaut définie — sauvegardez pour l\'appliquer.'));
  };
  // No reply means the plugin isn't running in the preview (uninstalled, revoked or
  // incompatible). Say so instead of leaving a dropdown that silently does nothing.
  const timer = setTimeout(() => {
    settle();
    toast(t('admin.orientationPluginMissing',
      'Le plugin « Orientation Axes » ne répond pas — installez-le pour définir la vue par défaut.'), 'error');
    renderDefaultView();
  }, ORIENTATION_REPLY_TIMEOUT);
  window.addEventListener('message', onReply);
  try {
    win.postMessage(message, window.location.origin);
  } catch (_) {
    settle();
  }
}

function updateVisibilityUI() {
  const hidden = !!_draft?.hidden;
  if (DOM.fVisible) DOM.fVisible.checked = !hidden;
  if (DOM.visBadge) {
    DOM.visBadge.textContent = hidden ? t('admin.hidden', 'Masqué') : t('admin.visible', 'Visible');
    DOM.visBadge.className = 'vis-badge ' + (hidden ? 'is-hidden' : 'is-visible');
  }
  if (DOM.visHint) {
    DOM.visHint.textContent = hidden
      ? t('admin.hiddenHint', 'Absent de l\'explorer public.')
      : t('admin.visibleHint', 'Visible dans l\'explorer public.');
  }
}

// Persist a dataset's hidden flag and sync every surface (list + open editor).
// Reused by the config-panel checkbox and the per-item list button, so it works
// for ANY dataset id — not only the currently selected one.
async function applyVisibility(id, newHidden) {
  const data = await apiFetch(`${API_DATASETS}?action=set_visibility&id=${encodeURIComponent(id)}`,
    { method: 'POST', body: JSON.stringify({ hidden: newHidden }) });
  if (!data?.ok) {
    toast(t('admin.visibilityError', 'Erreur lors du changement de visibilité.'), 'error');
    return false;
  }
  const idx = _datasets.findIndex((d) => d.id === id);
  if (idx !== -1) _datasets[idx].hidden = newHidden;
  // Visibility is persisted immediately, independent of the draft save. If the
  // toggled dataset is the one open in the editor, mirror the flag into draft +
  // original so it doesn't register as an unsaved diff.
  if (_current?.id === id) {
    _current.hidden = newHidden;
    if (_draft) _draft.hidden = newHidden;
    if (_original) _original.hidden = newHidden;
    updateVisibilityUI();
  }
  renderList();
  toast(newHidden ? t('admin.datasetHidden', 'Dataset masqué de l\'explorer.') : t('admin.datasetShown', 'Dataset visible dans l\'explorer.'));
  return true;
}

// Config-panel checkbox (checked = "visible").
async function toggleVisibility() {
  if (!_current) return;
  const newHidden = !!DOM.fVisible && !DOM.fVisible.checked;
  DOM.fVisible.disabled = true;
  const ok = await applyVisibility(_current.id, newHidden);
  DOM.fVisible.disabled = false;
  if (!ok && DOM.fVisible) DOM.fVisible.checked = !newHidden;  // revert on failure
}

// Per-item list button — toggles visibility without opening the dataset.
async function toggleItemVisibility(id, btn) {
  const ds = _datasets.find((d) => d.id === id);
  if (!ds) return;
  if (btn) btn.disabled = true;
  const ok = await applyVisibility(id, !ds.hidden);
  if (!ok && btn) btn.disabled = false;  // on success the list re-renders
}

// ── Gallery ────────────────────────────────────────────────────
// Images attached to the dataset (annotated captures, figures). The BYTES are
// committed the moment they are dropped — a separate gallery_add call, not the
// Save button — because a half-uploaded image has no meaning to keep in a draft.
// Order and captions, on the other hand, are ordinary form state: they ride along
// in _draft and land with Save. Uploading therefore also advances _original, so a
// fresh image never registers as an unsaved change.
// The image travels as its raw bytes (Content-Type image/*), so the ceiling is the
// server's own: the `list` answer states it (galleryMaxBytes — the platform's 8 MiB,
// lowered to post_max_size on a PHP host configured tighter). 5 MiB until it is known.
let _galleryMaxBytes = 5 * 1024 * 1024;
const GALLERY_MAX_ITEMS = 40;
const GALLERY_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

function galleryItems() {
  return Array.isArray(_draft?.gallery) ? _draft.gallery : [];
}

function galleryUrl(file) {
  // A byte URL: built from `path` (where the dataset lives on disk), not from
  // `id` (what addresses the record in the API). The two carry the same string;
  // naming the right one is what keeps it that way. The server never recycles a
  // file name (it suffixes -1, -2…), so the previous bytes can't be shown.
  return `DATA_WEB/${_current.path || _current.id}/gallery/${encodeURIComponent(file)}`;
}

/** The 320 px copy the server keeps in gallery/thumbs/, or the original when the
 *  entry has none (yet). */
function galleryThumbUrl(item) {
  const m = typeof item?.thumb === 'string'
    && /^thumbs\/([A-Za-z0-9][A-Za-z0-9._-]{0,90}\.(?:webp|jpg))$/.exec(item.thumb);
  return m ? `DATA_WEB/${_current.path || _current.id}/gallery/thumbs/${encodeURIComponent(m[1])}`
           : galleryUrl(item?.file);
}

// Datasets whose gallery predates thumbnails get them made once, the first time
// the gallery is shown (the server's `gallery_thumbs`), never on every render.
const _thumbsRequested = new Set();
async function ensureGalleryThumbs() {
  const id = _current?.id;
  if (!id || _draft?.staging || _thumbsRequested.has(id)) return;
  if (!galleryItems().some((it) => it && !it.thumb)) return;
  _thumbsRequested.add(id);
  try {
    const data = await apiFetch(`${API_DATASETS}?action=gallery_thumbs&id=${encodeURIComponent(id)}`,
      { method: 'POST', body: '{}' });
    if (data && data.ok && _current?.id === id) {
      // Only the derived `thumb` fields are taken over: captions and order the
      // operator is editing stay as they are in the draft.
      const thumbs = new Map((data.gallery || []).map((g) => [g.file, g.thumb]));
      for (const list of [_draft?.gallery, _original?.gallery]) {
        (Array.isArray(list) ? list : []).forEach((g) => { if (g && thumbs.get(g.file)) g.thumb = thumbs.get(g.file); });
      }
      renderGallery();
    }
  } catch (_) { /* the grid keeps showing the originals */ }
}

function renderGallery() {
  if (!DOM.galleryGrid) return;
  const items = galleryItems();
  const editable = isStagingEditable(_draft) && !_draft?.staging;

  if (DOM.galleryEmpty) {
    DOM.galleryEmpty.style.display = items.length ? 'none' : 'block';
    DOM.galleryEmpty.textContent = _draft?.staging
      ? t('admin.galleryStaging', 'Publiez l\'import pour pouvoir lui attacher des images.')
      : t('admin.galleryEmpty', 'Aucune image attachée pour l\'instant.');
  }
  if (DOM.galleryDrop) {
    DOM.galleryDrop.classList.toggle('is-disabled', !editable);
    DOM.galleryDrop.setAttribute('aria-disabled', String(!editable));
  }

  DOM.galleryGrid.innerHTML = items.map((it, i) => `
    <div class="gal-item" data-gal-index="${i}">
      <img class="gal-thumb" src="${escHtml(galleryThumbUrl(it))}" alt="${escHtml(it.caption || it.file)}" loading="lazy">
      <div class="gal-meta">
        <input class="config-input gal-caption" type="text" maxlength="400"
               data-gal-caption="${i}" value="${escHtml(it.caption || '')}"
               placeholder="${escHtml(t('admin.galleryCaptionPlaceholder', 'Légende (optionnelle)'))}"
               ${editable ? '' : 'disabled'}>
        <div class="gal-actions">
          <button class="adm-btn adm-btn-ghost adm-btn-sm" data-gal-move="-1" data-gal-index="${i}"
                  title="${escHtml(t('admin.galleryMoveUp', 'Déplacer vers le haut'))}"
                  ${i === 0 || !editable ? 'disabled' : ''}>↑</button>
          <button class="adm-btn adm-btn-ghost adm-btn-sm" data-gal-move="1" data-gal-index="${i}"
                  title="${escHtml(t('admin.galleryMoveDown', 'Déplacer vers le bas'))}"
                  ${i === items.length - 1 || !editable ? 'disabled' : ''}>↓</button>
          <button class="adm-btn adm-btn-ghost adm-btn-sm gal-del" data-gal-delete="${escHtml(it.file)}"
                  title="${escHtml(t('admin.galleryDelete', 'Supprimer l\'image'))}"
                  ${editable ? '' : 'disabled'}>🗑</button>
        </div>
      </div>
    </div>`).join('');
}

/**
 * Fold the gallery the server answered (the one stored on disk after an add or a
 * delete) into the draft and the baseline.
 *
 * The server decides WHICH files exist and their derived fields (`thumb`); the
 * draft keeps the order and the captions/titles the operator is editing, the
 * baseline keeps its own. A file the server added is appended to both, so the
 * upload itself is never reported as an unsaved change while an unsaved caption
 * or reorder still is.
 */
function mergeGallery(draftList, baseList, serverList) {
  const server = new Map();
  (Array.isArray(serverList) ? serverList : []).forEach((g) => {
    if (g && typeof g.file === 'string' && !server.has(g.file)) server.set(g.file, g);
  });
  const fold = (local) => {
    const out = [];
    const seen = new Set();
    (Array.isArray(local) ? local : []).forEach((g) => {
      const stored = server.get(g?.file);
      if (!stored || seen.has(g.file)) return;
      seen.add(g.file);
      const item = deepClone(stored);
      if (Object.prototype.hasOwnProperty.call(g, 'caption')) item.caption = g.caption;
      if (Object.prototype.hasOwnProperty.call(g, 'title')) item.title = g.title;
      out.push(item);
    });
    server.forEach((stored, file) => { if (!seen.has(file)) out.push(deepClone(stored)); });
    return out;
  };
  return { draft: fold(draftList), base: fold(baseList) };
}

/** Take a server-confirmed gallery without losing the operator's pending edits. */
function commitGallery(gallery) {
  const merged = mergeGallery(_draft?.gallery, _original?.gallery, gallery);
  if (_draft) _draft.gallery = merged.draft;
  if (_original) _original.gallery = merged.base;
  syncDirty();
  renderGallery();
}

async function uploadGalleryFiles(files) {
  if (!_current || !_draft) return;
  if (_draft.staging) { toast(t('admin.galleryStaging', 'Publiez l\'import pour pouvoir lui attacher des images.'), 'error'); return; }
  const list = Array.from(files || []);
  if (!list.length) return;

  // Every request of this batch goes to the dataset it was dropped on. Once the
  // operator opens another one (or this one closes), the rest is not sent and no
  // answer is written into the editor that replaced it.
  const id = _current.id;
  const gen = _selectGen;
  const stillOpen = () => _selectGen === gen && _current?.id === id && !!_draft;
  let unsent = 0;

  DOM.galleryDrop?.classList.add('is-busy');
  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    if (!stillOpen()) { unsent = list.length - i; break; }
    if (galleryItems().length >= GALLERY_MAX_ITEMS) {
      toast(t('admin.galleryFull', `Maximum ${GALLERY_MAX_ITEMS} images par dataset.`, { max: GALLERY_MAX_ITEMS }), 'error');
      break;
    }
    if (!GALLERY_TYPES.includes(file.type)) {
      toast(t('admin.galleryBadType', `« ${file.name} » : format non supporté (PNG, JPEG, WebP, GIF).`, { name: file.name }), 'error');
      continue;
    }
    if (file.size > _galleryMaxBytes) {
      const max = `${Math.floor(_galleryMaxBytes / (1024 * 1024) * 10) / 10} MB`;
      toast(t('admin.galleryTooLargeMax', `« ${file.name} » dépasse ${max}.`, { name: file.name, max }), 'error');
      continue;
    }
    // Raw bytes, read by the browser straight from the file: no base64 detour. The
    // server takes the extension from the magic bytes, never from this name.
    const res = await apiFetchStatus(
      `${API_DATASETS}?action=gallery_add&id=${encodeURIComponent(id)}&filename=${encodeURIComponent(file.name)}`,
      { method: 'POST', body: file, headers: { 'Content-Type': file.type } });
    const data = res.data;
    if (!stillOpen()) { unsent = list.length - i - 1; break; }
    if (data?.ok) {
      commitGallery(data.gallery);
    } else {
      if (datasetWriteRefusal(res.status, data)) break;
      const reason = data?.error || (res.status ? `HTTP ${res.status}` : t('admin.unknownError', 'Inconnue'));
      toast(t('admin.galleryUploadError', `Envoi de « ${file.name} » impossible : ${reason}`, { name: file.name, reason }), 'error');
    }
  }
  DOM.galleryDrop?.classList.remove('is-busy');
  if (DOM.galleryFile) DOM.galleryFile.value = '';
  if (unsent > 0) {
    toast(t('admin.galleryUploadInterrupted',
      `Un autre dataset a été ouvert : ${unsent} image(s) non envoyée(s).`, { count: unsent }), 'error');
  }
}

async function deleteGalleryImage(fileName) {
  if (!_current || !fileName) return;
  const id = _current.id;
  const gen = _selectGen;
  if (!confirm(t('admin.galleryConfirmDelete', 'Supprimer cette image ? Le fichier est effacé du dossier du dataset.'))) return;
  const res = await apiFetchStatus(`${API_DATASETS}?action=gallery_delete&id=${encodeURIComponent(id)}`,
    { method: 'POST', body: JSON.stringify({ file: fileName }) });
  const data = res?.data;
  if (data?.ok) {
    // The file is gone from the dataset it was deleted from; the editor only takes
    // the answer if that dataset is still the one open.
    if (_selectGen === gen && _current?.id === id && _draft) commitGallery(data.gallery);
    toast(t('admin.galleryDeleted', 'Image supprimée ✓'));
  } else if (!datasetWriteRefusal(res?.status || 0, data)) {
    toast(t('admin.galleryDeleteError', 'Suppression impossible.'), 'error');
  }
}

function moveGalleryImage(index, delta) {
  const items = galleryItems();
  const to = index + delta;
  if (!items[index] || to < 0 || to >= items.length) return;
  const next = items.slice();
  [next[index], next[to]] = [next[to], next[index]];
  _draft.gallery = next;
  syncDirty();
  renderGallery();
  // Keep focus on the button the operator is repeatedly clicking.
  DOM.galleryGrid?.querySelector(`[data-gal-move="${delta}"][data-gal-index="${to}"]`)?.focus();
}

function wireGallery() {
  if (!DOM.galleryDrop) return;

  const pick = () => { if (!DOM.galleryDrop.classList.contains('is-disabled')) DOM.galleryFile?.click(); };
  DOM.galleryDrop.addEventListener('click', pick);
  DOM.galleryDrop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
  });
  ['dragenter', 'dragover'].forEach((ev) => DOM.galleryDrop.addEventListener(ev, (e) => {
    e.preventDefault();
    if (!DOM.galleryDrop.classList.contains('is-disabled')) DOM.galleryDrop.classList.add('is-over');
  }));
  ['dragleave', 'drop'].forEach((ev) => DOM.galleryDrop.addEventListener(ev, (e) => {
    e.preventDefault();
    DOM.galleryDrop.classList.remove('is-over');
  }));
  DOM.galleryDrop.addEventListener('drop', (e) => {
    if (DOM.galleryDrop.classList.contains('is-disabled')) return;
    uploadGalleryFiles(e.dataTransfer?.files);
  });
  DOM.galleryFile?.addEventListener('change', (e) => uploadGalleryFiles(e.target.files));

  DOM.galleryGrid?.addEventListener('click', (e) => {
    const del = e.target.closest('[data-gal-delete]');
    if (del) { deleteGalleryImage(del.getAttribute('data-gal-delete')); return; }
    const mv = e.target.closest('[data-gal-move]');
    if (mv) moveGalleryImage(Number(mv.getAttribute('data-gal-index')), Number(mv.getAttribute('data-gal-move')));
  });
  DOM.galleryGrid?.addEventListener('input', (e) => {
    const cap = e.target.closest('[data-gal-caption]');
    if (!cap) return;
    const item = galleryItems()[Number(cap.getAttribute('data-gal-caption'))];
    if (!item) return;
    item.caption = cap.value;
    syncDirty();
  });
}

// ── Save / Reset ───────────────────────────────────────────────
let _saving = false;
/** The editor shows one dataset and its draft belongs to that same dataset, nothing in flight on it. */
function editorIsSettled() {
  return !!_current && !!_draft && !_selectLoading && _draftId === _current.id && _deletingId !== _current.id;
}

async function saveDataset() {
  if (!_current || !_draft || _saving) return;
  if (!editorIsSettled()) {
    toast(t('admin.toastSaveStale', 'The dataset is still loading, save again in a moment.'), 'error');
    return;
  }
  _saving = true;
  try { await saveDatasetNow(); } finally { _saving = false; }
}

async function saveDatasetNow() {
  const savedId = _current.id;
  if (_draft.type !== '2d' && DOM.fVoxX && ![DOM.fVoxX, DOM.fVoxY, DOM.fVoxZ].every((el) => {
    const raw = String(el.value).trim();
    const ok = raw === '' || (Number.isFinite(Number(raw)) && Number(raw) > 0);
    el.setAttribute('aria-invalid', ok ? 'false' : 'true');
    return ok;
  })) {
    toast(t('admin.voxelInvalid', 'Voxel size must be a positive number.'), 'error');
    return;
  }
  DOM.btnSave.disabled = true;
  DOM.btnSave.innerHTML = `<span class="spinner spinner-sm"></span> ${escHtml(t('admin.saving', 'Sauvegarde…'))}`;

  if (_isCalibratingOrientation && DOM.previewFrame.contentWindow) {
    const draftAtStart = _draft;
    DOM.previewFrame.contentWindow.postMessage({ type: 'GET_ORIENTATION' }, window.location.origin);
    const reply = await new Promise((resolve) => {
      const handler = (e) => {
        if (e.source !== DOM.previewFrame.contentWindow) return;
        if (e.data?.type === 'ORIENTATION_RESULT') {
          if (e.data.orientation2d && typeof e.data.orientation2d === 'object') {
            const o = e.data.orientation2d;
            draftAtStart.orientation2d = { rotationDeg: Number(o.rotationDeg) || 0, flipH: Boolean(o.flipH) };
          }
          const q = e.data.quaternion;
          const a = Array.isArray(q) ? q.slice() : (q && typeof q === 'object' ? [q.x, q.y, q.z, q.w] : null);
          if (a && a.length === 4 && a.every(Number.isFinite)) {
            const len = Math.hypot(a[0], a[1], a[2], a[3]);
            if (len > 1e-6) {
              const n = a.map((v) => v / len);
              draftAtStart.orientation = Array.isArray(q) ? n : { x: n[0], y: n[1], z: n[2], w: n[3] };
            }
          }
          window.removeEventListener('message', handler);
          resolve({ ok: !e.data.error });
        }
      };
      window.addEventListener('message', handler);
      setTimeout(() => { window.removeEventListener('message', handler); resolve({ ok: false }); }, 4000);
    });
    if (!reply.ok) {
      // Calibration stays on: the drag is still in the preview and a save without it would drop it.
      DOM.btnSave.disabled = false;
      DOM.btnSave.innerHTML = t('admin.save', '💾 Sauvegarder');
      toast(t('admin.orientationNoReply', 'The preview did not return the orientation. Wait until the volume is shown, then save again.'), 'error');
      return;
    }
    if (_current?.id !== savedId || _draft !== draftAtStart || !editorIsSettled()) {
      DOM.btnSave.disabled = false;
      DOM.btnSave.innerHTML = t('admin.save', '💾 Sauvegarder');
      toast(t('admin.toastSaveStale', 'The dataset is still loading, save again in a moment.'), 'error');
      return;
    }
    _isCalibratingOrientation = false;
    paintOrientationControls(false);
    pushOrientationBase();
    DOM.previewFrame.contentWindow.postMessage({ type: 'CALIBRATE_ORIENTATION_STOP' }, window.location.origin);
  }

  collectForm();

  // The backend MERGES this body into metadata.json, and the type is not the
  // editor's to set: it is derived from the directory the dataset lives in and
  // re-asserted server-side on every write. Posting it back could only ever
  // persist a stale or inconsistent value, so it is left out of the payload.
  // `formatVersion` is the pipeline's and the data updates' (they raise it when a
  // conversion completes): a draft opened before an update would put the old version
  // back, and the dataset would then claim a format its files no longer have.
  const snapshot = deepClone(_draft);
  const { type: _serverOwnedType, formatVersion: _serverOwnedFormat, ...payload } = snapshot;
  const data = await apiFetch(`${API_DATASETS}?action=save&id=${encodeURIComponent(savedId)}`,
    { method: 'POST', body: JSON.stringify(payload) });

  DOM.btnSave.disabled = false;
  DOM.btnSave.innerHTML = t('admin.save', '💾 Sauvegarder');

  if (data?.ok) {
    toast(t('admin.toastSaved', 'Dataset sauvegardé ✓'));
    // The operator may have opened another dataset, or typed more, while the
    // request was in flight: the baseline moves only for the dataset that was
    // actually written, and to what was written.
    if (_current && _current.id === savedId && _draft) {
      _original = snapshot;
      syncDirty();
      DOM.topbarName.textContent = _draft.name;
    }
    const idx = _datasets.findIndex((d) => d.id === savedId);
    if (idx !== -1) _datasets[idx] = { ..._datasets[idx], name: snapshot.name, stage: snapshot.stage, embryo: snapshot.embryo, configured: true };
    renderList();
    // No catalog rebuild: it is derived from metadata.json on every request.
  } else if (!datasetWriteRefusal(0, data)) {
    toast(t('admin.toastSaveError', 'Erreur lors de la sauvegarde.'), 'error');
  }
}

function resetDataset() { discardChanges(); }

function paintCaptureButton(busy) {
  if (!DOM.btnSetPreview) return;
  if (busy) {
    DOM.btnSetPreview.disabled = true;
    DOM.btnSetPreview.innerHTML = `<span class="spinner spinner-sm"></span> ${escHtml(t('admin.capturing', 'Capture…'))}`;
  } else {
    DOM.btnSetPreview.disabled = !_draft || !isStagingEditable(_draft);
    DOM.btnSetPreview.innerHTML = t('admin.setPreview', '📸 Redéfinir la preview');
  }
}

/** Ask the preview page for a thumbnail; the answer (or its absence) gives the button back. */
function requestCapture() {
  const win = DOM.previewFrame?.contentWindow;
  if (!_current || !win || _capture || !editorIsSettled()) return;
  const id = `capture-${++_captureSeq}`;
  const timer = setTimeout(() => {
    if (_capture?.id !== id) return;
    _capture = null;
    paintCaptureButton(false);
    toast(t('admin.captureUnavailable', 'The preview did not answer. Wait until it has finished loading, then try again.'), 'error');
  }, CAPTURE_REPLY_TIMEOUT);
  _capture = { id, timer, datasetId: _current.id };
  paintCaptureButton(true);
  win.postMessage({ type: 'REQUEST_SCREENSHOT', requestId: id }, window.location.origin);
}

/** Forget a pending capture (dataset switched, preview unloaded): its answer is ignored. */
function cancelCapture() {
  if (!_capture) return;
  clearTimeout(_capture.timer);
  _capture = null;
  paintCaptureButton(false);
}

/** SCREENSHOT_RESPONSE from the preview page: only the answer to the pending request counts. */
function onCaptureResponse(data) {
  if (!_capture || data.requestId !== _capture.id) return;
  clearTimeout(_capture.timer);
  const captureOf = _capture.datasetId;
  _capture = null;
  paintCaptureButton(false);
  if (data.success && typeof data.dataUrl === 'string' && data.dataUrl) {
    if (captureOf === _current?.id) saveThumbnail(data.dataUrl, captureOf);
    return;
  }
  // A code from the page, logged; the operator reads a sentence.
  console.error('[Datasets] Preview capture failed:', data.error);
  toast(data.error === 'not_ready'
    ? t('admin.captureUnavailable', 'The preview did not answer. Wait until it has finished loading, then try again.')
    : t('admin.captureFailed', 'The preview could not be captured. Try again; if it keeps failing, reload the preview.'), 'error');
}

async function saveThumbnail(dataUrl, datasetId) {
  if (!_current || _current.id !== datasetId) return;
  if (DOM.btnSetPreview) {
    DOM.btnSetPreview.disabled = true;
    DOM.btnSetPreview.innerHTML = `<span class="spinner spinner-sm"></span> ${escHtml(t('admin.savingPreview', 'Enregistrement…'))}`;
  }
  const data = await apiFetch(`${API_DATASETS}?action=save_thumbnail&id=${encodeURIComponent(datasetId)}`,
    { method: 'POST', body: JSON.stringify({ image: dataUrl }) });
  if (DOM.btnSetPreview && _current?.id === datasetId) {
    DOM.btnSetPreview.disabled = false;
    DOM.btnSetPreview.innerHTML = t('admin.setPreview', '📸 Redéfinir la preview');
  }
  if (data?.ok) {
    toast(t('admin.toastPreviewUpdated', 'Preview mise à jour ✓'));
    // A staged dataset's thumbnail comes back as a proxy URL that already carries
    // a query string, so the cache-buster must extend it, not start a new one.
    const sep = String(data.path).includes('?') ? '&' : '?';
    const newThumbUrl = `${data.path}${sep}v=${Date.now()}`;
    if (_current?.id === datasetId) _current.thumbnail = newThumbUrl;
    const idx = _datasets.findIndex((d) => d.id === datasetId);
    if (idx !== -1) _datasets[idx].thumbnail = newThumbUrl;
    renderList();
    // No catalog rebuild: it is derived from metadata.json on every request.
  } else {
    const reason = data?.error || t('admin.unknownError', 'Inconnue');
    toast(t('admin.toastPreviewError', `Erreur lors de l'enregistrement de la preview : ${reason}`, { reason }), 'error');
  }
}

// Same reading as the pipeline's stage parser: E8.5, E8,5, E8-5 (dash fractions 25/5/75)
// and the compact E85 / E105 (a leading 1 keeps two day digits); 0 for an unknown stage.
function parseStageNumeric(stage) {
  const m = String(stage || '').match(/E(\d+)(?:[.,](\d+)|-(25|5|75)(?!\d))?/i);
  if (!m) return 0;
  let day = m[1];
  let frac = m[2] || m[3] || '';
  if (!frac && day.length > 1) {
    const dayLen = day[0] === '1' ? 2 : 1;
    frac = day.slice(dayLen);
    day = day.slice(0, dayLen);
  }
  return parseFloat(frac ? `${day}.${frac}` : day);
}

// ── Wiring ─────────────────────────────────────────────────────
function wire() {
  DOM.btnSave.addEventListener('click', saveDataset);
  DOM.btnReset.addEventListener('click', resetDataset);
  DOM.btnDelete?.addEventListener('click', deleteCurrent);
  DOM.btnTrash?.addEventListener('click', () => openTrash({
    onChange: () => { loadDatasets(); refreshTrashCount(); },
  }));
  wireGallery();

  let _searchTimer = null;
  DOM.datasetSearch.addEventListener('input', (e) => {
    _searchQuery = e.target.value;
    DOM.searchClear.style.display = _searchQuery ? 'block' : 'none';
    clearTimeout(_searchTimer);
    _searchTimer = setTimeout(renderList, 120);
  });
  DOM.searchClear.addEventListener('click', () => {
    _searchQuery = ''; DOM.datasetSearch.value = '';
    DOM.searchClear.style.display = 'none'; renderList();
    // The button just hid itself: keyboard focus would fall to the page body.
    DOM.datasetSearch.focus();
  });
  // Delegated: the strip is re-generated on every language switch and after a
  // type is renamed, so a per-button listener would be lost (or stacked).
  DOM.filterTabs?.addEventListener('click', (e) => {
    const tab = e.target.closest('.filter-tab');
    if (!tab) return;
    _typeFilter = tab.dataset.type;
    syncFilterTabs();
    renderList();
  });

  [DOM.fName, DOM.fStage, DOM.fEmbryo, DOM.fDescription, DOM.fVoxX, DOM.fVoxY, DOM.fVoxZ]
    .forEach((e) => e && e.addEventListener('input', () => {
      if (e.getAttribute('aria-invalid') === 'true') e.setAttribute('aria-invalid', 'false');
      syncDirty();
    }));

  if (DOM.fVisible) DOM.fVisible.addEventListener('change', toggleVisibility);

  if (DOM.fExposure) DOM.fExposure.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value) / 100;
    if (DOM.fExposureVal) DOM.fExposureVal.textContent = `${val.toFixed(2)}×`;
    if (_draft) { _draft.exposure = val; syncDirty(); schedulePreviewUpdate(); }
  });

  if (DOM.orientationAxesList) {
    DOM.orientationAxesList.addEventListener('change', (e) => {
      const code = e.target?.dataset?.axisShow;
      if (!code) return;
      const hidden = new Set(readOrientationCfg().hidden);
      if (e.target.checked) hidden.delete(code); else hidden.add(code);
      writeOrientationCfg({ hidden: [...hidden] });
      pushOrientationAxes();
    });
    DOM.orientationAxesList.addEventListener('input', (e) => {
      const code = e.target?.dataset?.axisLabel;
      if (!code) return;
      writeOrientationCfg({ labels: { ...readOrientationCfg().labels, [code]: e.target.value } });
      renderDefaultView();   // the preset options quote the arm names
      // The gizmo is rebuilt from scratch on every push — debounce so typing a name
      // doesn't discard and re-upload six sprite textures per keystroke.
      clearTimeout(_axesPushTimer);
      _axesPushTimer = setTimeout(pushOrientationAxes, PREVIEW_DEBOUNCE * 2);
    });
  }

  if (DOM.fSampleSide) DOM.fSampleSide.addEventListener('change', (e) => {
    const input = e.target;
    if (!_draft || !input || input.type !== 'radio') return;
    _draft.upsideDown = input.value === '1';
    syncDirty();
    pushSampleSide();
  });

  bindTimeRange();

  if (DOM.fDefaultView) DOM.fDefaultView.addEventListener('change', () => {
    const value = DOM.fDefaultView.value;
    if (value === 'none') { writeOrientationCfg({ defaultView: null }); renderDefaultView(); return; }
    if (value === 'custom') { requestOrientationView({ type: 'GET_ORIENTATION_VIEW' }); return; }
    requestOrientationView({ type: 'APPLY_ORIENTATION_VIEW', value: { preset: value } });
  });

  if (DOM.btnCaptureView) DOM.btnCaptureView.addEventListener('click', () => {
    requestOrientationView({ type: 'GET_ORIENTATION_VIEW' });
  });

  if (DOM.btnDefineOrientation) DOM.btnDefineOrientation.addEventListener('click', () => {
    if (!_current || previewHidden()) return;
    _isCalibratingOrientation = !_isCalibratingOrientation;
    paintOrientationControls(_isCalibratingOrientation);
    try {
      DOM.previewFrame.contentWindow?.postMessage(
        { type: _isCalibratingOrientation ? 'CALIBRATE_ORIENTATION_START' : 'CALIBRATE_ORIENTATION_STOP' }, window.location.origin);
    } catch (_) { /* preview unloaded */ }
    syncDirty();
  });

  if (DOM.btnSetPreview) DOM.btnSetPreview.addEventListener('click', requestCapture);

  DOM.previewFrame.addEventListener('load', () => {
    // The blank page that unloads a viewer is not a preview: keep the placeholder.
    const src = DOM.previewFrame.getAttribute('src');
    if (!src || src === 'about:blank') return;
    DOM.previewLoading.style.display = 'none';
    DOM.previewFrameWrap.style.display = 'flex';
    if (_current) {
      DOM.previewLabelName.textContent = _draft?.name || _current.id;
      const d = _draft?.dimensions || {};
      DOM.previewLabelDim.textContent = !d.x ? '' : (d.z > 1 ? `${d.x}×${d.y}×${d.z} · ${d.c}ch` : `${d.x}×${d.y} px`);
      DOM.previewLabelBar.style.display = 'flex';
    }
    schedulePreviewUpdate();
    // The plugin booted from the SAVED metadata; mirror any unsaved axis edits so
    // the preview shows the draft, not the file.
    pushOrientationAxes();
  });

  // Ctrl/Cmd+S, only while this tab is the visible one and a dataset is open.
  bindTabSave('datasets', () => { if (!_draft) return false; saveDataset(); return true; });

  // Sync from the embedded viewer iframe.
  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin) return;   // SEC-006
    if (DOM.previewFrame?.contentWindow && e.source !== DOM.previewFrame.contentWindow) return;
    if (e.data?.type === 'SYNC_CHANNELS' && e.data.value && _draft?.channels) {
      const idx = e.data.channelIndex;
      if (idx !== undefined && _draft.channels[idx]) {
        const isEnabled = e.data.value.enabled !== undefined ? e.data.value.enabled : e.data.value.active;
        _draft.channels[idx].active = isEnabled ?? true;
        _draft.channels[idx].color = e.data.value.color;
        _draft.channels[idx].min = e.data.value.min;
        _draft.channels[idx].max = e.data.value.max;
        _draft.channels[idx].gamma = e.data.value.gamma;
        _draft.channels[idx].name = e.data.value.name;
        syncDirty();
      }
    }
    if (e.data?.type === 'SYNC_EXPOSURE' && e.data.value !== undefined && _draft) {
      _draft.exposure = e.data.value;
      if (DOM.fExposure) DOM.fExposure.value = Math.max(20, Math.min(500, Math.round(e.data.value * 100)));
      if (DOM.fExposureVal) DOM.fExposureVal.textContent = `${e.data.value.toFixed(2)}×`;
      syncDirty();
    }
    if (e.data?.type === 'SCREENSHOT_RESPONSE') onCaptureResponse(e.data);
  });
}

export const DatasetsTab = {
  id: 'datasets',
  titleKey: 'admin.navDatasets',
  titleDefault: 'Datasets',
  mounted: false,
  mount() {
    refDom();
    registerDirtyGuard('datasets', () => _dirty, () => discardChanges());
    setDatasetOpener(openDataset);
    setOpenDatasetGetter(() => _current?.id || null);
    renderFilterTabs();
    wire();
    _previewMq = typeof window.matchMedia === 'function' ? window.matchMedia(PREVIEW_HIDDEN_QUERY) : null;
    _previewMq?.addEventListener?.('change', onPreviewVisibilityChange);
    applyPreviewGate();
    _firstLoadPending = true;
    loadDatasets().finally(() => { _firstLoadPending = false; });
    refreshTrashCount();
    // An import promotes a dataset from "not editable" to "editable" the instant
    // its coarse LOD lands, and that must show up here without a reload. The
    // manager emits on every progress tick (a few times a second), so re-list only
    // when the STATE SET actually changed — otherwise this would fire an API
    // request per tick for the whole duration of a multi-hour transfer.
    Upload.subscribe(onImportChange);
  },
  // A type renamed in the Dataset types tab must show up on the chips here the
  // next time this tab is opened, not only after a reload.
  // The first load is already under way when mount() has just run.
  activate() { renderFilterTabs(); if (!_firstLoadPending) loadDatasets(); },
  relabel() {
    renderFilterTabs();
    renderList();
    if (!_draft) return;
    // A repaint in the new language is not a cancel: the preview is still
    // calibrating, and Save must still read the pose back from it.
    const calibrating = _isCalibratingOrientation;
    populateForm();
    applyStagingChrome(_draft);
    if (calibrating) { _isCalibratingOrientation = true; paintOrientationControls(true); }
  },
};
