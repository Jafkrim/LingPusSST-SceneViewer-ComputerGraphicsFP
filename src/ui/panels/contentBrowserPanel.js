import defaultUiSettings from '@/config/uiSettings.json';
import previewSettings from '@/config/previewSettings.json';
import { AssetPreviewRenderer } from '@/ui/assetPreviewRenderer.js';
import { getUiScale, preventNonInputTextSelection } from '@/ui/panels/shared/domHelpers.js';
import {
  collectBrowserEntries,
  formatCenterText,
} from '@/ui/panels/contentBrowser/browserEntries.js';
import { attachMarqueeSelection } from '@/ui/panels/contentBrowser/browserMarquee.js';
import { attachAssetCardDrag } from '@/ui/panels/contentBrowser/browserDragSource.js';

const CB_DEFAULTS = previewSettings.contentBrowser.defaults;
const CB_LABELS = previewSettings.contentBrowser.labels;
const CB_TREE = previewSettings.contentBrowser.tree;
const CB_TIMING = previewSettings.contentBrowser.timing;
const CB_RELEVANCE = previewSettings.contentBrowser.relevance;
const CB_MARQUEE = previewSettings.contentBrowser.marquee;
const CB_DRAG = previewSettings.contentBrowser.assetDrag;

export class ContentBrowserPanel {
  constructor({ eventBus, assetResolver, config = defaultUiSettings }) {
    this.eventBus = eventBus;
    this.assetResolver = assetResolver;
    this.config = config;

    const cbCfg = {
      ...defaultUiSettings.contentBrowser,
      ...(this.config.contentBrowser ?? {}),
    };
    this.config.contentBrowser = cbCfg;

    this.rootLabel = cbCfg.rootLabel ?? CB_DEFAULTS.rootLabel;
    this.categories = cbCfg.categories;
    this.folderRules = cbCfg.folderRules ?? {};
    this.previewImages = Boolean(cbCfg.previewImages ?? CB_DEFAULTS.previewImages);
    this.previewFormats = {
      ...defaultUiSettings.contentBrowser.previewFormats,
      ...(cbCfg.previewFormats ?? {}),
    };
    this.config.contentBrowser.previewFormats = { ...this.previewFormats };
    this.searchMinChars = cbCfg.searchMinChars;

    this._previewRenderer = new AssetPreviewRenderer({
      assetResolver: this.assetResolver,
      resolution: cbCfg.previewResolution ?? CB_DEFAULTS.previewResolutionPx,
      uiScale: getUiScale(this.config),
    });

    this._categoryOrder = new Map(this.categories.map((c, idx) => [c.id, idx]));

    this.visible = Boolean(this.config.panels?.contentBrowserVisible);
    this.hierarchyVisible = Boolean(cbCfg.hierarchyVisible);
    this.filtersVisible = Boolean(cbCfg.filtersVisible);
    this._activeFilters = new Set(cbCfg.activeFilters ?? this.categories.map((c) => c.id));
    // The browser always opens at the root, so the tree starts compact (only the current folder's path is open).
    this._expandedNodes = new Set(['']);

    this._currentPath = '';
    this._selectedKeys = new Set();
    this._lastAnchorKey = null;
    this._renderedEntries = [];
    this._cardElements = new Map();

    this._committedQuery = '';
    this._history = [''];
    this._historyIndex = 0;

    this.el = document.createElement('section');
    this.el.className = 'hud-panel hud-content-browser';
    this.el.setAttribute('data-ui-interactive', 'true');

    preventNonInputTextSelection(this.el, (target) => target === this._searchInput, {
      clearOnMouseUp: true,
    });

    this._buildDom();
    if (typeof ResizeObserver !== 'undefined') {
      this._breadcrumbObserver = new ResizeObserver(() => this._layoutBreadcrumbs());
      this._breadcrumbObserver.observe(this._breadcrumbEl);
    }
    this._disposeMarquee = attachMarqueeSelection({
      gridEl: this._gridEl,
      marqueeEl: this._marqueeEl,
      getCardElements: () => this._cardElements,
      getSelectedKeys: () => this._selectedKeys,
      setSelectedKeys: (next) => {
        this._selectedKeys = next;
      },
      onSyncSelection: () => this._syncSelectionVisuals(),
      onClearSelection: () => {
        if (this._selectedKeys.size > 0) {
          this._selectedKeys.clear();
          this._lastAnchorKey = null;
          this._syncSelectionVisuals();
        }
      },
      cfg: CB_MARQUEE,
    });

    this._unsubs = this._bindEvents();
    this._syncPaneVisibility();
  }

  _buildDom() {
    this.header = document.createElement('div');
    this.header.className = 'hud-panel__header hud-cb__header';

    this._toggleHierarchyBtn = document.createElement('button');
    this._toggleHierarchyBtn.type = 'button';
    this._toggleHierarchyBtn.className = 'hud-panel__control hud-cb__toggle-btn';
    this._toggleHierarchyBtn.textContent = CB_LABELS.hierarchy;
    this._toggleHierarchyBtn.addEventListener('click', () => {
      this.hierarchyVisible = !this.hierarchyVisible;
      this.config.contentBrowser.hierarchyVisible = this.hierarchyVisible;
      this._syncPaneVisibility();
      this._emitConfigChanged();
    });

    this._toggleFiltersBtn = document.createElement('button');
    this._toggleFiltersBtn.type = 'button';
    this._toggleFiltersBtn.className = 'hud-panel__control hud-cb__toggle-btn';
    this._toggleFiltersBtn.textContent = CB_LABELS.filters;
    this._toggleFiltersBtn.addEventListener('click', () => {
      this.filtersVisible = !this.filtersVisible;
      this.config.contentBrowser.filtersVisible = this.filtersVisible;
      this._syncPaneVisibility();
      this._emitConfigChanged();
    });

    this._backBtn = document.createElement('button');
    this._backBtn.type = 'button';
    this._backBtn.className = 'hud-panel__control hud-cb__icon-btn';
    this._backBtn.textContent = CB_LABELS.back;
    this._backBtn.addEventListener('click', () => this._stepHistory(-1));

    this._fwdBtn = document.createElement('button');
    this._fwdBtn.type = 'button';
    this._fwdBtn.className = 'hud-panel__control hud-cb__icon-btn';
    this._fwdBtn.textContent = CB_LABELS.forward;
    this._fwdBtn.addEventListener('click', () => this._stepHistory(1));

    this._breadcrumbEl = document.createElement('div');
    this._breadcrumbEl.className = 'hud-cb__breadcrumbs';

    this._searchWrap = document.createElement('div');
    this._searchWrap.className = 'hud-cb__search-wrap';

    this._searchInput = document.createElement('input');
    this._searchInput.type = 'text';
    this._searchInput.className = 'hud-panel__control hud-cb__search';
    this._searchInput.autocomplete = 'off';
    this._searchInput.spellcheck = false;

    this._searchClearBtn = document.createElement('button');
    this._searchClearBtn.type = 'button';
    this._searchClearBtn.className = 'hud-cb__search-clear';
    this._searchClearBtn.textContent = CB_LABELS.clearSearch;
    this._searchClearBtn.style.display = 'none';
    this._searchClearBtn.addEventListener('click', () => {
      this._searchInput.value = '';
      this._searchClearBtn.style.display = 'none';
      this._commitSearch();
    });

    this._searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this._commitSearch();
      } else if (e.key === 'Escape') {
        this._searchInput.value = '';
        this._searchClearBtn.style.display = 'none';
        this._commitSearch();
        this._searchInput.blur();
      }
    });

    this._searchInput.addEventListener('input', () => {
      const hasText = this._searchInput.value.length > 0;
      this._searchClearBtn.style.display = hasText ? 'flex' : 'none';
      if (this._searchInput.value.trim() === '' && this._committedQuery !== '') {
        this._commitSearch();
      }
    });

    this._searchWrap.append(this._searchInput, this._searchClearBtn);
    this.header.append(
      this._toggleHierarchyBtn,
      this._toggleFiltersBtn,
      this._backBtn,
      this._fwdBtn,
      this._breadcrumbEl,
      this._searchWrap
    );

    this.body = document.createElement('div');
    this.body.className = 'hud-cb__body';

    this._treeEl = document.createElement('nav');
    this._treeEl.className = 'hud-cb__tree';

    this._filtersEl = document.createElement('aside');
    this._filtersEl.className = 'hud-cb__filters';

    this._gridEl = document.createElement('div');
    this._gridEl.className = 'hud-cb__grid';

    this._marqueeEl = document.createElement('div');
    this._marqueeEl.className = 'hud-cb__marquee';
    this._marqueeEl.style.display = 'none';
    this._gridEl.appendChild(this._marqueeEl);

    this.body.append(this._treeEl, this._filtersEl, this._gridEl);

    this._footerEl = document.createElement('div');
    this._footerEl.className = 'hud-cb__footer';

    this.el.append(this.header, this.body, this._footerEl);
  }

  _bindEvents() {
    return [
      this.eventBus?.on?.('content:manifestUpdated', (manifest) => {
        // Manifest pushes arrive in bursts; coalesce them and skip no-op refreshes so thumbnails
        // are not re-rendered when nothing in public/ actually changed.
        clearTimeout(this._manifestTimer);
        this._manifestTimer = setTimeout(
          () => this._handleManifestUpdated(manifest),
          CB_TIMING.manifestDebounceMs
        );
      }),
      this.eventBus?.on?.('ui:contentBrowserChanged', (patch = {}) => {
        let dirty = false;
        if (typeof patch.previewImages === 'boolean' && patch.previewImages !== this.previewImages) {
          this.previewImages = patch.previewImages;
          this.config.contentBrowser.previewImages = this.previewImages;
          dirty = true;
        }
        if (patch.previewFormats && typeof patch.previewFormats === 'object') {
          this.previewFormats = { ...this.previewFormats, ...patch.previewFormats };
          this.config.contentBrowser.previewFormats = { ...this.previewFormats };
          dirty = true;
        }
        if (dirty) {
          this._renderGrid();
        }
      }),
      this.eventBus?.on?.('ui:scaleChanged', ({ percent, scale } = {}) => {
        const nextScale =
          typeof scale === 'number' && !Number.isNaN(scale)
            ? scale
            : typeof percent === 'number' && !Number.isNaN(percent)
              ? percent / 100
              : null;
        if (nextScale === null) return;
        clearTimeout(this._scaleDebounceTimer);
        this._scaleDebounceTimer = setTimeout(() => {
          if (this._previewRenderer?.setUiScale?.(nextScale)) {
            this._renderGrid();
          }
        }, CB_TIMING.scaleDebounceMs);
      }),
    ].filter(Boolean);
  }

  _collectManifestPaths(manifest) {
    const paths = new Set();
    const walk = (node) => {
      if (!node) return;
      for (const file of node.files ?? []) paths.add(`f:${file.logicalPath}`);
      for (const dir of node.directories ?? []) {
        paths.add(`d:${dir.logicalPath}`);
        walk(dir);
      }
    };
    walk(manifest?.tree ?? this.assetResolver?.getManifest?.()?.tree);
    return paths;
  }

  _handleManifestUpdated(manifest) {
    const nextPaths = this._collectManifestPaths(manifest);
    const prevPaths = this._manifestPaths;
    this._manifestPaths = nextPaths;

    const unchanged =
      prevPaths &&
      prevPaths.size === nextPaths.size &&
      [...nextPaths].every((p) => prevPaths.has(p));
    if (unchanged) return;

    // Only thumbnails of files that disappeared need to be dropped; the rest stay cached.
    if (prevPaths) {
      for (const p of prevPaths) {
        if (!nextPaths.has(p) && p.startsWith('f:')) {
          this._previewRenderer.invalidate?.(p.slice(2));
        }
      }
    } else {
      this._previewRenderer.clearCache();
    }

    if (this._currentPath && !this.assetResolver?.getDirectoryNode?.(this._currentPath)) {
      this._currentPath = '';
    }
    // Refresh: open only the folder the user is in, fold everything else back.
    this._compactTreeTo(this._currentPath);
    this._renderAll();
  }

  _isPreviewAllowedForEntry(entry) {
    if (!this.previewImages || entry.kind !== 'asset') return false;
    if (this.previewFormats[entry.catId] === false) return false;
    return this._previewRenderer.canPreview(entry.item.logicalPath);
  }

  _handleCardClick(e, entry) {
    e.stopPropagation();
    const key = entry.key;

    if (e.shiftKey && this._lastAnchorKey) {
      const keys = this._renderedEntries.map((item) => item.key);
      const startIdx = keys.indexOf(this._lastAnchorKey);
      const endIdx = keys.indexOf(key);
      if (startIdx !== -1 && endIdx !== -1) {
        const [from, to] = startIdx < endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        if (!e.ctrlKey && !e.metaKey) {
          this._selectedKeys.clear();
        }
        for (let i = from; i <= to; i += 1) {
          this._selectedKeys.add(keys[i]);
        }
      }
    } else if (e.ctrlKey || e.metaKey) {
      if (this._selectedKeys.has(key)) {
        this._selectedKeys.delete(key);
      } else {
        this._selectedKeys.add(key);
      }
      this._lastAnchorKey = key;
    } else {
      this._selectedKeys.clear();
      this._selectedKeys.add(key);
      this._lastAnchorKey = key;
    }

    this._syncSelectionVisuals();
  }

  _syncSelectionVisuals() {
    for (const [key, cardEl] of this._cardElements.entries()) {
      cardEl.classList.toggle('is-selected', this._selectedKeys.has(key));
    }

    const total = this._renderedEntries.length;
    const selectedCount = [...this._selectedKeys].filter((k) => this._cardElements.has(k)).length;
    this._footerEl.textContent =
      selectedCount > 0
        ? CB_LABELS.itemsSelected
            .replace('{total}', String(total))
            .replace('{selected}', String(selectedCount))
        : CB_LABELS.itemsCount.replace('{total}', String(total));
  }

  _emitConfigChanged() {
    this.eventBus?.emit?.('ui:contentBrowserChanged', {
      previewImages: this.previewImages,
      previewFormats: { ...this.previewFormats },
      hierarchyVisible: this.hierarchyVisible,
      filtersVisible: this.filtersVisible,
      activeFilters: [...this._activeFilters],
      expandedNodes: [...this._expandedNodes],
    });
  }

  _syncPaneVisibility() {
    this.body.classList.toggle('is-hierarchy-hidden', !this.hierarchyVisible);
    this.body.classList.toggle('is-filters-hidden', !this.filtersVisible);
    this._toggleHierarchyBtn.classList.toggle('is-active', this.hierarchyVisible);
    this._toggleFiltersBtn.classList.toggle('is-active', this.filtersVisible);
  }

  _commitSearch() {
    const raw = this._searchInput.value.trim();
    if (raw.length === 0) {
      this._committedQuery = '';
      this._renderGrid();
      return;
    }
    if (raw.length < this.searchMinChars) return;
    this._committedQuery = raw;
    this._renderGrid();
  }

  /** Collapses the tree to just the root and the ancestors of `logicalPath` (the folder the user is in). */
  _compactTreeTo(logicalPath) {
    this._expandedNodes.clear();
    this._expandAncestors(logicalPath);
  }

  _expandAncestors(logicalPath) {
    this._expandedNodes.add('');
    if (!logicalPath) return;
    const parts = logicalPath.split('/');
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      this._expandedNodes.add(acc);
    }
  }

  _navigate(logicalPath = '', pushHistory = true) {
    const clean = String(logicalPath ?? '')
      .replace(/\\/g, '/')
      .replace(/^\/+|\/+$/g, '');

    this._currentPath = clean;
    this._compactTreeTo(clean);
    this._selectedKeys.clear();
    this._lastAnchorKey = null;

    if (pushHistory) {
      this._history = this._history.slice(0, this._historyIndex + 1);
      this._history.push(clean);
      this._historyIndex = this._history.length - 1;
    }

    this._renderAll();
  }

  _stepHistory(delta) {
    const nextIdx = this._historyIndex + delta;
    if (nextIdx < 0 || nextIdx >= this._history.length) return;
    this._historyIndex = nextIdx;
    this._navigate(this._history[nextIdx], false);
  }

  _renderBreadcrumbs() {
    this._breadcrumbEl.innerHTML = '';
    this._backBtn.disabled = this._historyIndex <= 0;
    this._fwdBtn.disabled = this._historyIndex >= this._history.length - 1;

    const crumbs = [{ label: this.rootLabel, path: '' }];
    if (this._currentPath) {
      const parts = this._currentPath.split('/');
      let acc = '';
      for (const part of parts) {
        acc = acc ? `${acc}/${part}` : part;
        crumbs.push({ label: part, path: acc });
      }
    }
    this._crumbs = crumbs;
    this._layoutBreadcrumbs();

    const currentLabel = crumbs[crumbs.length - 1]?.label ?? this.rootLabel;
    this._searchInput.placeholder = CB_LABELS.searchPlaceholder.replace('{name}', currentLabel);
  }

  /** Draws the breadcrumb trail; when it does not fit, leading crumbs collapse into a leading "…". */
  _layoutBreadcrumbs() {
    const el = this._breadcrumbEl;
    const crumbs = this._crumbs ?? [];
    if (!el || crumbs.length === 0) return;

    const draw = (start) => {
      el.innerHTML = '';
      const addSep = () => {
        const sep = document.createElement('span');
        sep.className = 'hud-cb__crumb-sep';
        sep.textContent = CB_LABELS.crumbSeparator;
        el.appendChild(sep);
      };

      if (start > 0) {
        const hidden = crumbs[start - 1];
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'hud-cb__crumb-btn hud-cb__crumb-more';
        more.textContent = CB_LABELS.crumbEllipsis;
        more.title = crumbs
          .slice(0, start)
          .map((c) => c.label)
          .join(` ${CB_LABELS.crumbSeparator} `);
        more.addEventListener('click', () => this._navigate(hidden.path));
        el.appendChild(more);
        addSep();
      }

      for (let i = start; i < crumbs.length; i += 1) {
        if (i > start) addSep();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hud-cb__crumb-btn';
        btn.textContent = crumbs[i].label;
        btn.addEventListener('click', () => this._navigate(crumbs[i].path));
        el.appendChild(btn);
      }
    };

    let start = 0;
    draw(0);
    if (el.clientWidth <= 0) return;
    while (el.scrollWidth > el.clientWidth + 1 && start < crumbs.length - 1) {
      start += 1;
      draw(start);
    }
  }

  _renderTree() {
    const rootNode = this.assetResolver?.getManifest?.()?.tree;
    this._treeEl.innerHTML = '';
    if (!rootNode) return;

    const renderNode = (node, depth) => {
      const pathKey = node.logicalPath ?? '';
      const dirs = node.directories ?? [];
      const hasChildren = dirs.length > 0;
      const isExpanded = this._expandedNodes.has(pathKey);
      const isActive = this._currentPath === pathKey;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hud-cb__tree-item${isActive ? ' is-active' : ''}`;
      btn.style.paddingLeft = `calc(${CB_TREE.basePaddingPx + depth * CB_TREE.indentPx}px * var(--ui-scale, 1))`;

      const caret = document.createElement('span');
      caret.className = 'hud-cb__tree-caret';
      caret.textContent = hasChildren
        ? isExpanded
          ? CB_LABELS.treeExpanded
          : CB_LABELS.treeCollapsed
        : '';
      if (hasChildren) {
        caret.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this._expandedNodes.has(pathKey)) {
            this._expandedNodes.delete(pathKey);
          } else {
            this._expandedNodes.add(pathKey);
          }
          this._renderTree();
          this._emitConfigChanged();
        });
      }

      const text = document.createElement('span');
      text.textContent = depth === 0 ? this.rootLabel : node.name;

      btn.append(caret, text);
      btn.addEventListener('click', () => this._navigate(pathKey));
      this._treeEl.appendChild(btn);

      if (hasChildren && isExpanded) {
        for (const childDir of dirs) {
          renderNode(childDir, depth + 1);
        }
      }
    };

    renderNode(rootNode, 0);
  }

  _renderFilters() {
    this._filtersEl.innerHTML = '';

    const headerRow = document.createElement('div');
    headerRow.className = 'hud-cb__filters-header';

    const title = document.createElement('span');
    title.textContent = CB_LABELS.categories;

    const activeCount = this.categories.filter((c) => this._activeFilters.has(c.id)).length;
    const filterState =
      activeCount === this.categories.length ? 'all' : activeCount === 0 ? 'none' : 'custom';
    const stateLabels = {
      all: CB_LABELS.filtersAll,
      none: CB_LABELS.filtersNone,
      custom: CB_LABELS.filtersCustom,
    };
    const toggleAllBtn = document.createElement('button');
    toggleAllBtn.type = 'button';
    toggleAllBtn.className = `hud-panel__control hud-cb__filters-state is-${filterState}`;
    toggleAllBtn.textContent = stateLabels[filterState];
    // Button is sized to the longest possible label so it never changes width.
    const longestLabel = Math.max(...Object.values(stateLabels).map((l) => String(l).length));
    toggleAllBtn.style.setProperty('--filters-state-ch', String(longestLabel + 2));
    toggleAllBtn.addEventListener('click', () => {
      // All -> None, None -> All, Custom -> All
      if (filterState === 'all') {
        this._activeFilters.clear();
      } else {
        this._activeFilters = new Set(this.categories.map((c) => c.id));
      }
      this.config.contentBrowser.activeFilters = [...this._activeFilters];
      this._renderFilters();
      this._renderGrid();
      this._emitConfigChanged();
    });

    headerRow.append(title, toggleAllBtn);
    this._filtersEl.appendChild(headerRow);

    for (const cat of this.categories) {
      const active = this._activeFilters.has(cat.id);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `hud-cb__filter-pill${active ? ' is-active' : ''}`;
      pill.style.setProperty('--cat-color', `var(--cb-cat-${cat.id})`);

      const swatch = document.createElement('span');
      swatch.className = 'hud-cb__filter-swatch';

      const text = document.createElement('span');
      text.textContent = cat.label;

      pill.append(swatch, text);
      pill.addEventListener('click', () => {
        if (this._activeFilters.has(cat.id)) {
          this._activeFilters.delete(cat.id);
        } else {
          this._activeFilters.add(cat.id);
        }
        this.config.contentBrowser.activeFilters = [...this._activeFilters];
        this._renderFilters();
        this._renderGrid();
        this._emitConfigChanged();
      });

      this._filtersEl.appendChild(pill);
    }
  }

  _attachPreviewVisual(previewEl, entry, fallbackGlyphEl) {
    const logicalPath = entry.item.logicalPath;
    const cachedUrl = this._previewRenderer.getCached(logicalPath);

    const applyThumb = (dataUrl) => {
      if (!dataUrl || !this._isPreviewAllowedForEntry(entry)) return;
      const img = document.createElement('img');
      img.className = 'hud-cb__thumb-img';
      img.src = dataUrl;
      img.alt = entry.name;
      img.draggable = false;
      fallbackGlyphEl.replaceWith(img);
    };

    if (cachedUrl) {
      applyThumb(cachedUrl);
      return;
    }

    this._previewRenderer.requestPreview(logicalPath).then((dataUrl) => {
      if (!previewEl.isConnected) return;
      applyThumb(dataUrl);
    });
  }

  _buildCardElement(entry) {
    const isSelected = this._selectedKeys.has(entry.key);
    const card = document.createElement('div');
    card.role = 'button';
    card.tabIndex = 0;
    card.className = `hud-cb__card${isSelected ? ' is-selected' : ''}`;
    card.style.setProperty('--cat-color', `var(--cb-cat-${entry.catId})`);
    card.title = entry.kind === 'folder' ? entry.name : entry.item.logicalPath;

    const preview = document.createElement('div');
    preview.className = 'hud-cb__preview';

    const badge = document.createElement('span');
    badge.className = 'hud-cb__badge';
    badge.textContent = entry.catLabel;
    preview.appendChild(badge);

    const glyph = document.createElement('span');
    glyph.className =
      entry.kind === 'folder'
        ? 'hud-cb__glyph hud-cb__glyph--folder'
        : 'hud-cb__glyph hud-cb__glyph--type';
    glyph.textContent =
      entry.kind === 'folder' ? CB_LABELS.folderGlyph : formatCenterText(entry, CB_LABELS);
    preview.appendChild(glyph);

    if (this._isPreviewAllowedForEntry(entry)) {
      this._attachPreviewVisual(preview, entry, glyph);
    }

    const nameEl = document.createElement('span');
    nameEl.className = 'hud-cb__name';
    nameEl.textContent = entry.name;

    card.append(preview, nameEl);

    if (entry.kind === 'asset') {
      card.addEventListener('pointerenter', () => {
        this.eventBus?.emit?.('content:hoverAsset', {
          ...entry.item,
          category: entry.item.folder,
        });
      });
      attachAssetCardDrag(card, entry.item, {
        eventBus: this.eventBus,
        thresholdPx: CB_DRAG.thresholdPx,
      });
    }

    card.addEventListener('click', (e) => this._handleCardClick(e, entry));
    card.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      if (entry.kind === 'folder') {
        entry.onOpen();
        return;
      }

      const selectedAssets = this._renderedEntries.filter(
        (item) => item.kind === 'asset' && this._selectedKeys.has(item.key)
      );
      const targets = selectedAssets.length > 0 ? selectedAssets : [entry];
      for (const target of targets) {
        this.eventBus?.emit?.('content:activateAsset', {
          ...target.item,
          category: target.item.folder,
        });
      }
    });

    return card;
  }

  _renderGrid() {
    const startNode =
      this.assetResolver?.getDirectoryNode?.(this._currentPath) ??
      this.assetResolver?.getManifest?.()?.tree;
    const entries = collectBrowserEntries({
      startNode,
      query: this._committedQuery,
      categories: this.categories,
      categoryOrder: this._categoryOrder,
      activeFilters: this._activeFilters,
      folderRules: this.folderRules,
      onOpenFolder: (path) => this._navigate(path),
      relevance: CB_RELEVANCE,
    });

    this._renderedEntries = entries;
    this._cardElements.clear();

    this._gridEl.innerHTML = '';
    this._gridEl.appendChild(this._marqueeEl);

    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hud-cb__empty';
      empty.textContent = this._committedQuery
        ? CB_LABELS.emptyNoResults.replace('{query}', this._committedQuery)
        : CB_LABELS.emptyDefault;
      this._gridEl.appendChild(empty);
    } else {
      for (const entry of entries) {
        const card = this._buildCardElement(entry);
        this._cardElements.set(entry.key, card);
        this._gridEl.appendChild(card);
      }
    }

    this._syncSelectionVisuals();
  }

  _renderAll() {
    this._renderBreadcrumbs();
    this._renderTree();
    this._renderFilters();
    this._renderGrid();
  }

  applyConfig(cbCfg = {}) {
    if (typeof cbCfg.rootLabel === 'string') {
      this.rootLabel = cbCfg.rootLabel;
    }
    if (cbCfg.folderRules && typeof cbCfg.folderRules === 'object') {
      this.folderRules = cbCfg.folderRules;
    }
    if (typeof cbCfg.previewImages === 'boolean') {
      this.previewImages = cbCfg.previewImages;
    }
    if (cbCfg.previewFormats && typeof cbCfg.previewFormats === 'object') {
      this.previewFormats = {
        ...this.previewFormats,
        ...cbCfg.previewFormats,
      };
    }
    if (typeof cbCfg.hierarchyVisible === 'boolean') {
      this.hierarchyVisible = cbCfg.hierarchyVisible;
    }
    if (typeof cbCfg.filtersVisible === 'boolean') {
      this.filtersVisible = cbCfg.filtersVisible;
    }
    if (Array.isArray(cbCfg.activeFilters)) {
      this._activeFilters = new Set(cbCfg.activeFilters);
    }
    this._syncPaneVisibility();
    this._renderAll();
  }

  mount(parent) {
    parent.appendChild(this.el);
    this._renderAll();
    this.setVisible(this.visible);
  }

  setVisible(next) {
    const prev = this.visible;
    this.visible = Boolean(next);
    this.el.style.display = this.visible ? '' : 'none';
    if (prev !== this.visible) {
      this.eventBus?.emit?.('ui:contentBrowserVisibilityChanged', { visible: this.visible });
    }
  }

  resetToDefault() {
    const def = defaultUiSettings.contentBrowser ?? {};
    this.hierarchyVisible = Boolean(def.hierarchyVisible ?? CB_DEFAULTS.hierarchyVisible);
    this.filtersVisible = Boolean(def.filtersVisible ?? CB_DEFAULTS.filtersVisible);
    this._activeFilters = new Set(
      Array.isArray(def.activeFilters) ? def.activeFilters : this.categories.map((c) => c.id)
    );
    this._expandedNodes = new Set(
      Array.isArray(def.expandedNodes) ? def.expandedNodes : CB_DEFAULTS.expandedNodes
    );
    this._currentPath = '';
    this._selectedKeys.clear();
    this._lastAnchorKey = null;
    this._committedQuery = '';
    if (this._searchInput) {
      this._searchInput.value = '';
    }
    if (this._searchClearBtn) {
      this._searchClearBtn.style.display = 'none';
    }
    this._history = [''];
    this._historyIndex = 0;

    this.config.contentBrowser = {
      ...this.config.contentBrowser,
      hierarchyVisible: this.hierarchyVisible,
      filtersVisible: this.filtersVisible,
      activeFilters: [...this._activeFilters],
      expandedNodes: [...this._expandedNodes],
    };

    this._syncPaneVisibility();
    this._renderAll();
    this._emitConfigChanged();
  }

  toggle() {
    this.setVisible(!this.visible);
  }

  dispose() {
    if (this._scaleDebounceTimer) {
      clearTimeout(this._scaleDebounceTimer);
      this._scaleDebounceTimer = null;
    }
    clearTimeout(this._manifestTimer);
    this._breadcrumbObserver?.disconnect?.();
    this._breadcrumbObserver = null;
    this._disposeMarquee?.();
    this._disposeMarquee = null;
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this._previewRenderer?.dispose?.();
    this.el.remove();
  }
}
