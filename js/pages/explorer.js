/* ============================================================
   IRIBHM Microscopy Platform — Explorer Logic
   ============================================================ */

const Explorer = (() => {
  let _currentView = 'grid'; // 'grid' or 'list'
  let _filters = {
    type: 'all',
    stage: 'all',
    search: ''
  };
  let _sortBy = 'name_asc';

  // A key the dictionary does not have yet reads as the English text, not as the key.
  function _tr(key, fallback) {
    const v = I18n.t(key);
    return v && v !== key ? v : fallback;
  }

  // Catalog fields are the operator's data (metadata.json): escaped before they
  // reach innerHTML, and a non-string stage (8.5 written as a number) is a text, not a crash.
  const esc = (v) => Utils.escapeHtml(v == null ? '' : String(v));
  const stageText = (d) => Utils.formatStage(d.stage == null ? '' : String(d.stage));

  /**
   * Initialize the Explorer
   */
  async function init() {
    // Init core systems. Instance config loads FIRST so I18n.t() can interpolate
    // the brand/specimen tokens and the head/brand reflect the operator's identity.
    await InstanceConfig.load();
    Theme.init();
    // PERF: I18n.init() and Catalog.load() are independent network fetches —
    // overlapping them makes first paint of the grid wait on max(), not the sum,
    // of the two. Both subsystems guard re-entry and tolerate their own failures.
    await Promise.all([I18n.init(), Catalog.load()]);
    InstanceConfig.applyHead();
    InstanceConfig.applyDom();
    if (typeof ExportManager !== 'undefined') ExportManager.init({ scope: 'explorer' });

    _updateThemeIcon();
    Theme.onChange(_updateThemeIcon);

    // Build the language switcher from the platform's discovered locales.
    Utils.populateLanguageMenu(window.switchLanguage);

    // Read URL params
    const params = new URLSearchParams(window.location.search);
    if (params.has('type')) {
      const type = params.get('type');
      if (Utils.isDatasetType(type)) {
        _filters.type = type;
        const radio = document.querySelector(`input[name="filter-type"][value="${type}"]`);
        if (radio) radio.checked = true;
      }
    }

    // Populate dynamic filters
    _populateStageFilter();

    // Bind event listeners
    _bindEvents();

    // Initial render
    _render();

    if (window.lucide) lucide.createIcons();
    document.body.classList.add('loaded');
  }

  function _updateThemeIcon() {
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    const icon = Theme.isDark() ? 'moon' : 'sun';
    btn.innerHTML = `<i data-lucide="${icon}" style="width:20px;height:20px"></i>`;
    if (window.lucide) lucide.createIcons({ nodes: [btn] });
  }

  function _populateStageFilter() {
    const group = document.getElementById('filter-stage-group');
    if (!group) return;
    // A retried catalog repopulates the list: drop what an earlier pass added.
    group.querySelectorAll('label[data-dynamic-stage]').forEach(el => el.remove());
    const stages = Catalog.getStages();

    stages.forEach(stage => {
      const label = Utils.el('label', { class: 'filter-option', 'data-dynamic-stage': '1' });
      const input = Utils.el('input', { type: 'radio', name: 'filter-stage', value: stage });
      const span = Utils.el('span', {}, Utils.formatStage(stage));
      label.appendChild(input);
      label.appendChild(span);
      group.appendChild(label);
    });
  }

  function _bindEvents() {
    // View Toggles
    const btnGrid = document.getElementById('btn-view-grid');
    const btnList = document.getElementById('btn-view-list');

    const showView = (view) => {
      _currentView = view;
      [[btnGrid, 'grid'], [btnList, 'list']].forEach(([btn, v]) => {
        if (!btn) return;
        btn.classList.toggle('active', v === view);
        btn.setAttribute('aria-pressed', String(v === view));
      });
      _render();
    };
    btnGrid?.addEventListener('click', () => showView('grid'));
    btnList?.addEventListener('click', () => showView('list'));

    // Search Input
    const searchInput = document.getElementById('search-input');
    searchInput?.addEventListener('input', Utils.debounce((e) => {
      _filters.search = e.target.value.trim();
      _render();
    }, 300));

    // Radio Filters. Delegated: the stage radios are rebuilt when the catalog is retried.
    document.addEventListener('change', (e) => {
      const radio = e.target;
      if (!radio || radio.type !== 'radio') return;
      if (radio.name === 'filter-type') _filters.type = radio.value;
      else if (radio.name === 'filter-stage') _filters.stage = radio.value;
      else return;
      _render();
    });

    // Sort Select
    const sortSelect = document.getElementById('sort-select');
    sortSelect?.addEventListener('change', (e) => {
      _sortBy = e.target.value;
      _render();
    });

    // Clear Filters
    document.getElementById('btn-clear-filters')?.addEventListener('click', () => {
      _filters = { type: 'all', stage: 'all', search: '' };
      if (searchInput) searchInput.value = '';
      document.querySelector('input[name="filter-type"][value="all"]').checked = true;
      document.querySelector('input[name="filter-stage"][value="all"]').checked = true;
      _render();
    });

    document.getElementById('dataset-container')?.addEventListener('click', (e) => {
      if (e.target.closest('[data-catalog-retry]')) {
        e.preventDefault();
        _retryCatalog();
        return;
      }
      const btn = e.target.closest('[data-download-id]');
      const compare = e.target.closest('[data-compare-id]');
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        const dataset = Catalog.getById(btn.dataset.downloadId);
        ExportManager.openDownloadCenter({ dataset, scope: 'explorer' });
      }
      if (compare) {
        e.preventDefault();
        e.stopPropagation();
        window.location.href = `compare.html?add=${encodeURIComponent(compare.dataset.compareId)}`;
      }
    });
  }

  function _render() {
    const container = document.getElementById('dataset-container');
    const resultsCount = document.getElementById('results-count');
    if (!container) return;

    // Filter
    let filtered = Catalog.filter({
      type: _filters.type !== 'all' ? _filters.type : null,
      stage: _filters.stage !== 'all' ? _filters.stage : null,
      search: _filters.search
    });

    // Sort
    const [sortField, sortDir] = _sortBy.split('_');
    filtered = Catalog.sort(filtered, sortField, sortDir === 'asc');

    // A failed catalog and an empty one both list nothing, but they are not the same
    // news: "0 datasets" would tell the visitor the collection is empty.
    const failed = Catalog.getLoadError();
    const empty = !failed && Catalog.getAll().length === 0;

    // Update count
    if (resultsCount) {
      resultsCount.textContent = failed || empty ? '' : I18n.t('explorer.resultsCount', { count: filtered.length });
    }

    // Render HTML
    if (failed) {
      container.className = 'empty-state';
      container.innerHTML = `
        <i data-lucide="cloud-off"></i>
        <h3>${esc(_tr('explorer.loadFailed', 'Could not load the datasets'))}</h3>
        <p style="margin-top:var(--space-2)">${esc(_tr('explorer.loadFailedHint', 'The catalog is unreachable right now. Check your connection and try again.'))}</p>
        <button type="button" class="btn btn-outline btn-sm" style="margin-top:var(--space-4)" data-catalog-retry>${esc(_tr('explorer.retry', 'Retry'))}</button>
      `;
    } else if (empty) {
      container.className = 'empty-state';
      container.innerHTML = `
        <i data-lucide="database"></i>
        <h3>${esc(_tr('explorer.noDatasets', 'No datasets yet'))}</h3>
        <p style="margin-top:var(--space-2)">${esc(_tr('explorer.noDatasetsHint', 'Datasets will appear here once they are published.'))}</p>
      `;
    } else if (filtered.length === 0) {
      container.className = 'empty-state';
      container.innerHTML = `
        <i data-lucide="search-x"></i>
        <h3>${I18n.t('app.noResults')}</h3>
        <p style="margin-top:var(--space-2)">${esc(_tr('explorer.noResultsHint', 'Try adjusting your filters or search query.'))}</p>
      `;
    } else {
      container.className = _currentView === 'grid' ? 'dataset-grid' : 'dataset-list';
      // PERF-028: single innerHTML write. The meta separator is emitted as an
      // HTML entity (&middot;) at the source so it renders correctly regardless
      // of charset handling, removing the former second-pass mojibake repair.
      container.innerHTML = filtered.map(d => _currentView === 'grid' ? _createGridCard(d) : _createListCard(d)).join('');
    }

    if (window.lucide) lucide.createIcons({ nodes: [container] });
  }

  function _createGridCard(dataset) {
    const stageDisplay = stageText(dataset);
    const dateDisplay = Utils.formatDate(dataset.date);

    const metaItems = [];
    if (stageDisplay !== '—') metaItems.push(`<span>${esc(stageDisplay)}</span>`);
    if (dateDisplay !== '—') metaItems.push(`<span>${esc(dateDisplay)}</span>`);
    const cellCount = Number(dataset.tracking?.cellCount) || 0;
    if (cellCount) metaItems.push(`<span>${cellCount} ${I18n.t('js.trackingCells').toLowerCase()}</span>`);

    // One real link (the title, stretched over the card by CSS) and sibling real buttons:
    // an interactive control is never nested inside the link.
    return `
      <article class="card dataset-card animate-fade-in-up" style="animation-duration:0.3s;">
        <div class="card-image" style="background: ${Utils.datasetTypeGradient(dataset.type)}; display:flex; align-items:center; justify-content:center;">
          ${_datasetPreview(dataset)}
        </div>
        <div class="card-body">
          <div style="display:flex;align-items:center;gap:var(--space-2);margin-bottom:var(--space-2)">
            ${_typeBadge(dataset)}
            ${_availabilityBadges(dataset)}
          </div>
          <div class="card-title"><a class="dataset-card-link" href="${_datasetUrl(dataset)}">${Utils.escapeHtml(dataset.name)}</a></div>
          <div class="card-subtitle">${Utils.escapeHtml(dataset.description || '')}</div>
          <div class="card-meta">${metaItems.join('<span style="opacity:0.3">&middot;</span>')}</div>
        </div>
        <div class="card-actions dataset-card-actions">
          <span class="btn btn-primary btn-sm" aria-hidden="true"><i data-lucide="eye"></i> ${esc(_tr('explorer.view', 'View'))}</span>
          ${_compareButton(dataset, `<i data-lucide="columns-3"></i> ${esc(_tr('nav.compare', 'Compare'))}`)}
          <button type="button" class="btn btn-outline btn-sm" data-download-id="${Utils.escapeHtml(dataset.id)}"><i data-lucide="download"></i> ${esc(_tr('app.download', 'Download'))}</button>
        </div>
      </article>
    `;
  }

  function _createListCard(dataset) {
    const stageDisplay = stageText(dataset);
    const dateDisplay = Utils.formatDate(dataset.date);

    return `
      <article class="dataset-list-item animate-fade-in" style="animation-duration:0.3s;">
        <div class="dataset-list-icon" style="background: ${Utils.datasetTypeGradient(dataset.type)};">
          ${dataset.thumbnail ? `<img src="${esc(dataset.thumbnail)}" alt="" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">` : `<i data-lucide="${Utils.datasetTypeIcon(dataset.type)}" style="color:var(--text-muted);opacity:0.6"></i>`}
        </div>
        <div class="dataset-list-content">
          <div style="display:flex;align-items:center;gap:var(--space-2);margin-bottom:var(--space-1)">
            ${_typeBadge(dataset, 'font-size:10px;padding:2px 6px;')}
            <span style="font-size:var(--text-sm);color:var(--text-secondary);">${stageDisplay !== '—' ? esc(stageDisplay) + ' &middot; ' : ''}${esc(dateDisplay)}</span>
            ${_availabilityBadges(dataset)}
          </div>
          <div class="dataset-list-title"><a class="dataset-card-link" href="${_datasetUrl(dataset)}">${Utils.escapeHtml(dataset.name)}</a></div>
          <div style="font-size:var(--text-sm);color:var(--text-secondary);">${Utils.escapeHtml(dataset.description || '')}</div>
        </div>
        <div class="dataset-list-actions">
          <span class="btn btn-primary btn-sm" aria-hidden="true">${esc(_tr('explorer.view', 'View'))}</span>
          ${_compareButton(dataset, esc(_tr('nav.compare', 'Compare')))}
          <button type="button" class="btn btn-outline btn-sm" data-download-id="${Utils.escapeHtml(dataset.id)}">${esc(_tr('app.download', 'Download'))}</button>
        </div>
      </article>
    `;
  }

  function _compareButton(dataset, label) {
    return `<button type="button" class="btn btn-outline btn-sm" data-compare-id="${Utils.escapeHtml(dataset.id)}">${label}</button>`;
  }

  // The colour class and the name both come from Utils: the name may be the
  // operator's own (config/instance.json), so it is escaped like catalog data.
  function _typeBadge(dataset, style = '') {
    const cls = Utils.datasetTypeBadgeClass(dataset.type);
    const label = Utils.escapeHtml(Utils.datasetTypeLabel(dataset.type));
    return `<span class="badge badge-dot ${cls}"${style ? ` style="${style}"` : ''}>${label}</span>`;
  }

  function _datasetUrl(dataset) {
    return Utils.datasetUrl(dataset);
  }

  function _datasetPreview(dataset) {
    if (dataset.thumbnail) {
      return `<img src="${esc(dataset.thumbnail)}" alt="" loading="lazy" decoding="async">`;
    }
    return `<i data-lucide="${Utils.datasetTypeIcon(dataset.type)}" style="width:48px;height:48px;color:var(--text-muted);opacity:0.4"></i>`;
  }

  function _availabilityBadges(dataset) {
    const downloads = dataset.downloads || [];
    const hasRaw = downloads.some(item => item.category === 'raw');
    // A tracked timelapse: its metadata carries a `tracking` block (cell tracks
    // drawn as a layer of the viewer).
    const hasTracking = Boolean(dataset.tracking && dataset.tracking.tracksPath);
    const hasLinked = typeof Catalog.hasRelated === 'function'
      ? Catalog.hasRelated(dataset.id)
      : (Catalog.getRelated?.(dataset.id) || []).length > 0;
    const badges = [];
    if (hasLinked) badges.push(`<span class="availability-badge">${esc(_tr('explorer.badgeLinked', 'Linked'))}</span>`);
    if (hasRaw) badges.push(`<span class="availability-badge">${esc(_tr('explorer.badgeRaw', 'Raw'))}</span>`);
    if (dataset.path) badges.push(`<span class="availability-badge">${esc(_tr('explorer.badgeWeb', 'Web'))}</span>`);
    if (hasTracking) badges.push(`<span class="availability-badge">${Utils.escapeHtml(I18n.t('explorer.tracked'))}</span>`);
    return badges.join('');
  }

  async function _retryCatalog() {
    const btn = document.querySelector('#dataset-container [data-catalog-retry]');
    if (btn) btn.disabled = true;
    await Catalog.load({ force: true });
    _populateStageFilter();
    _render();
  }

  function refresh() {
    _render();
  }

  return { init, refresh };
})();

// DEAD-035: global name retained for the inline HTML onclick handlers; the
// implementation lives once in Utils (shared by landing + explorer).
window.toggleDropdown = window.toggleDropdown || function toggleDropdown(id) {
  Utils.toggleDropdown(id);
};

window.switchLanguage = window.switchLanguage || async function switchLanguage(lang) {
  await I18n.setLanguage(lang);
  Utils.closeDropdowns(); // DEAD-035: shared dropdown-close step
  Utils.populateLanguageMenu(window.switchLanguage); // refresh active-item highlight
  // Page-specific: re-render the dataset grid in the new language
  Explorer.refresh();
};

// Bootstrap
document.addEventListener('DOMContentLoaded', Explorer.init);
