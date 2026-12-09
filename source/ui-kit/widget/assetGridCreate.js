import '../style/widget.css';

const CATEGORY_VAR = {
  '.scene.json'  : '--lp-cb-cat-scene',
  '.prefab.json' : '--lp-cb-cat-prefab',
  '.exr'         : '--lp-cb-cat-exr',
  '.hdr'         : '--lp-cb-cat-hdr',
  '.glb'         : '--lp-cb-cat-glb',
  '.gltf'        : '--lp-cb-cat-gltf',
  '.bin'         : '--lp-cb-cat-binary',
  '.png'         : '--lp-cb-cat-texture',
  '.jpg'         : '--lp-cb-cat-texture',
  '.jpeg'        : '--lp-cb-cat-texture',
  '.webp'        : '--lp-cb-cat-texture',
  '.tga'         : '--lp-cb-cat-texture',
};

const CATEGORIES = [
  { id: 'folder',  label: 'Folder',  cssVar: '--lp-cb-cat-folder',  exts: [] },
  { id: 'scene',   label: 'Scene',   cssVar: '--lp-cb-cat-scene',   exts: ['.scene.json'] },
  { id: 'prefab',  label: 'Prefab',  cssVar: '--lp-cb-cat-prefab',  exts: ['.prefab.json'] },
  { id: 'glb',     label: 'GLB',     cssVar: '--lp-cb-cat-glb',     exts: ['.glb'] },
  { id: 'gltf',    label: 'GLTF',    cssVar: '--lp-cb-cat-gltf',    exts: ['.gltf'] },
  { id: 'hdr',     label: 'HDR',     cssVar: '--lp-cb-cat-hdr',     exts: ['.hdr'] },
  { id: 'exr',     label: 'EXR',     cssVar: '--lp-cb-cat-exr',     exts: ['.exr'] },
  { id: 'texture', label: 'Texture', cssVar: '--lp-cb-cat-texture', exts: ['.png', '.jpg', '.jpeg', '.webp', '.tga'] },
  { id: 'binary',  label: 'Binary',  cssVar: '--lp-cb-cat-binary',  exts: ['.bin'] },
];

function categoryForExt(ext) {
  return CATEGORIES.find((c) => c.exts.includes(ext)) ?? { id: 'file', label: ext.replace(/^\./, '').toUpperCase() || 'FILE', cssVar: CATEGORY_VAR[ext] ?? '--lp-color-accent' };
}

// Content Browser widget: folder tree, breadcrumbs, back/forward, search, category filters, thumbnail grid, marquee selection, drag-to-viewport.
export function assetGridCreate({
  title           = 'Content Browser',
  dragThresholdPx = 6,
  onActivate      = null,
  onHoverAsset    = null,
  onDragStart     = null,
  onDragMove      = null,
  onDragEnd       = null,
} = {}) {
  const root = document.createElement('div');
  root.className = 'lp-cb';

  // Header bar
  const bar = document.createElement('div');
  bar.className = 'lp-cb__bar';

  const titleEl = document.createElement('span');
  titleEl.className   = 'lp-cb__title';
  titleEl.textContent = title;

  const backBtn = document.createElement('button');
  backBtn.type = 'button'; backBtn.className = 'lp-icon-btn'; backBtn.textContent = '←'; backBtn.title = 'Back';
  const fwdBtn  = document.createElement('button');
  fwdBtn.type  = 'button'; fwdBtn.className  = 'lp-icon-btn'; fwdBtn.textContent  = '→'; fwdBtn.title  = 'Forward';

  const crumbsEl = document.createElement('div');
  crumbsEl.className = 'lp-cb__crumbs';

  const searchWrap = document.createElement('div');
  searchWrap.className = 'lp-cb__search-wrap';
  const searchInput = document.createElement('input');
  searchInput.type = 'search'; searchInput.className = 'lp-input lp-cb__search'; searchInput.placeholder = 'Search content...';
  searchWrap.append(searchInput);

  const treeToggle = document.createElement('button');
  treeToggle.type = 'button'; treeToggle.className = 'lp-tb-btn is-active'; treeToggle.textContent = 'Folders';
  const filterToggle = document.createElement('button');
  filterToggle.type = 'button'; filterToggle.className = 'lp-tb-btn is-active'; filterToggle.textContent = 'Filters';

  bar.append(titleEl, backBtn, fwdBtn, crumbsEl, searchWrap, treeToggle, filterToggle);

  // Filter chips strip
  const filtersBar = document.createElement('div');
  filtersBar.className = 'lp-cb__filters';
  const activeCats = new Set(CATEGORIES.map((c) => c.id));
  const chipBtns   = new Map();

  const allChip = document.createElement('button');
  allChip.type = 'button'; allChip.className = 'lp-cb__chip'; allChip.textContent = 'All';
  allChip.addEventListener('click', () => {
    const allOn = activeCats.size === CATEGORIES.length;
    activeCats.clear();
    if (!allOn) for (const c of CATEGORIES) activeCats.add(c.id);
    syncChips();
    renderGrid();
  });
  filtersBar.append(allChip);

  for (const cat of CATEGORIES) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'lp-cb__chip is-active';
    const dot = document.createElement('span');
    dot.className = 'lp-cb__chip-dot';
    dot.style.background = `var(${cat.cssVar})`;
    const txt = document.createElement('span');
    txt.textContent = cat.label;
    chip.append(dot, txt);
    chip.addEventListener('click', () => {
      if (activeCats.has(cat.id)) activeCats.delete(cat.id);
      else activeCats.add(cat.id);
      syncChips();
      renderGrid();
    });
    chipBtns.set(cat.id, chip);
    filtersBar.append(chip);
  }

  function syncChips() {
    allChip.classList.toggle('is-active', activeCats.size === CATEGORIES.length);
    for (const [id, btn] of chipBtns) btn.classList.toggle('is-active', activeCats.has(id));
  }
  syncChips();

  // Body split: folder tree + scrollable grid + marquee overlay
  const body = document.createElement('div');
  body.className = 'lp-cb__body';

  const treePane = document.createElement('div');
  treePane.className = 'lp-cb__tree';

  const gridWrap = document.createElement('div');
  gridWrap.className = 'lp-cb__grid-wrap';
  const grid = document.createElement('div');
  grid.className = 'lp-cb__grid';
  const marqueeEl = document.createElement('div');
  marqueeEl.className = 'lp-cb__marquee';
  marqueeEl.style.display = 'none';
  gridWrap.append(grid, marqueeEl);

  body.append(treePane, gridWrap);

  const status = document.createElement('div');
  status.className = 'lp-cb__status';

  root.append(bar, filtersBar, body, status);

  // State
  let rootTree     = null;
  let allAssets    = [];
  let currentPath  = '';
  const navHistory = [''];
  let navIndex     = 0;
  const expanded   = new Set(['']);
  const selected   = new Set();
  const thumbnails = new Map(); // logicalPath -> url
  const cardImgs   = new Map(); // logicalPath -> img element

  function navigateTo(logicalPath, push = true) {
    currentPath = logicalPath;
    if (push) {
      navHistory.splice(navIndex + 1);
      if (navHistory[navHistory.length - 1] !== logicalPath) navHistory.push(logicalPath);
      navIndex = navHistory.length - 1;
    }
    selected.clear();
    renderTree();
    renderCrumbs();
    renderGrid();
    backBtn.disabled = navIndex <= 0;
    fwdBtn.disabled  = navIndex >= navHistory.length - 1;
  }

  backBtn.addEventListener('click', () => { if (navIndex > 0) { navIndex -= 1; navigateTo(navHistory[navIndex], false); } });
  fwdBtn.addEventListener('click',  () => { if (navIndex < navHistory.length - 1) { navIndex += 1; navigateTo(navHistory[navIndex], false); } });
  searchInput.addEventListener('input', () => renderGrid());
  treeToggle.addEventListener('click', () => {
    const show = treePane.style.display === 'none';
    treePane.style.display = show ? '' : 'none';
    treeToggle.classList.toggle('is-active', show);
  });
  filterToggle.addEventListener('click', () => {
    const show = filtersBar.style.display === 'none';
    filtersBar.style.display = show ? '' : 'none';
    filterToggle.classList.toggle('is-active', show);
  });

  function findNode(node, path) {
    if (!node) return null;
    if (node.logicalPath === path) return node;
    for (const child of node.directories ?? []) {
      const hit = findNode(child, path);
      if (hit) return hit;
    }
    return null;
  }

  function renderCrumbs() {
    crumbsEl.replaceChildren();
    const parts = currentPath ? currentPath.split('/') : [];
    const trail = [{ label: rootTree?.name ?? 'content', path: '' }];
    let acc = '';
    for (const p of parts) {
      acc = acc ? `${acc}/${p}` : p;
      trail.push({ label: p, path: acc });
    }
    trail.forEach((c, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'lp-cb__crumb-sep';
        sep.textContent = '›';
        crumbsEl.append(sep);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lp-cb__crumb';
      btn.textContent = c.label;
      btn.addEventListener('click', () => navigateTo(c.path));
      crumbsEl.append(btn);
    });
  }

  function renderTree() {
    treePane.replaceChildren();
    if (!rootTree) return;
    const build = (node, depth) => {
      const row = document.createElement('div');
      row.className = `lp-tree__row${node.logicalPath === currentPath ? ' is-selected' : ''}`;
      row.style.paddingLeft = `${6 + depth * 12}px`;

      const hasKids = (node.directories?.length ?? 0) > 0;
      const caret = document.createElement('span');
      caret.className = 'lp-tree__caret';
      caret.textContent = hasKids ? (expanded.has(node.logicalPath) ? '▾' : '▸') : '';
      caret.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!hasKids) return;
        if (expanded.has(node.logicalPath)) expanded.delete(node.logicalPath);
        else expanded.add(node.logicalPath);
        renderTree();
      });

      const name = document.createElement('span');
      name.className = 'lp-tree__label';
      name.textContent = node.name;

      row.append(caret, name);
      row.addEventListener('click', () => navigateTo(node.logicalPath));
      treePane.append(row);

      if (hasKids && expanded.has(node.logicalPath)) {
        for (const child of node.directories) build(child, depth + 1);
      }
    };
    build(rootTree, 0);
  }

  function visibleEntries() {
    const query = searchInput.value.trim().toLowerCase();
    const out   = [];
    if (query) {
      if (activeCats.has('folder')) {
        const walkDirs = (node) => {
          for (const d of node.directories ?? []) {
            if (d.name.toLowerCase().includes(query)) out.push({ kind: 'dir', item: d });
            walkDirs(d);
          }
        };
        if (rootTree) walkDirs(rootTree);
      }
      for (const f of allAssets) {
        const cat = categoryForExt(f.ext);
        if (!activeCats.has(cat.id)) continue;
        if (f.fileName.toLowerCase().includes(query) || f.logicalPath.toLowerCase().includes(query)) {
          out.push({ kind: 'file', item: f, cat });
        }
      }
      return out;
    }

    const dir = findNode(rootTree, currentPath) ?? rootTree;
    if (!dir) return out;
    if (activeCats.has('folder')) {
      for (const d of dir.directories ?? []) out.push({ kind: 'dir', item: d });
    }
    for (const f of dir.files ?? []) {
      const cat = categoryForExt(f.ext);
      if (activeCats.has(cat.id)) out.push({ kind: 'file', item: f, cat });
    }
    return out;
  }

  const cardByKey = new Map();

  function refreshSelectionClasses() {
    for (const [key, card] of cardByKey) card.classList.toggle('is-selected', selected.has(key));
    const selCount = selected.size;
    status.textContent = selCount > 0 ? `${cardByKey.size} items (${selCount} selected)` : `${cardByKey.size} items`;
  }

  function renderGrid() {
    cardByKey.clear();
    cardImgs.clear();
    grid.replaceChildren();
    const entries = visibleEntries();

    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className   = 'lp-cb__empty';
      empty.textContent = searchInput.value.trim() ? `No results for "${searchInput.value.trim()}".` : 'Folder is empty.';
      grid.append(empty);
      status.textContent = '0 items';
      return;
    }

    for (const entry of entries) {
      const key  = entry.kind === 'dir' ? `dir:${entry.item.logicalPath}` : entry.item.logicalPath;
      const card = document.createElement('div');
      card.className   = 'lp-cb__card';
      card.dataset.key = key;

      const thumb = document.createElement('div');
      thumb.className = 'lp-cb__thumb';

      const stripe = document.createElement('span');
      stripe.className = 'lp-cb__stripe';
      stripe.style.background = entry.kind === 'dir' ? 'var(--lp-cb-cat-folder)' : `var(${entry.cat.cssVar})`;

      const badge = document.createElement('span');
      badge.className   = 'lp-cb__badge';
      badge.textContent = entry.kind === 'dir' ? 'FOLDER' : entry.cat.label;

      if (entry.kind === 'dir') {
        const icon = document.createElement('span');
        icon.className   = 'lp-cb__glyph';
        icon.textContent = '📁';
        thumb.append(icon, badge, stripe);
      } else {
        const img = document.createElement('img');
        img.className = 'lp-cb__img';
        img.alt       = entry.item.name;
        img.draggable = false;
        const cached  = thumbnails.get(entry.item.logicalPath);
        if (cached) img.src = cached;
        else img.style.display = 'none';
        cardImgs.set(entry.item.logicalPath, img);
        const fallback = document.createElement('span');
        fallback.className   = 'lp-cb__glyph lp-cb__glyph--ext';
        fallback.textContent = entry.cat.label;
        fallback.style.display = cached ? 'none' : '';
        img.addEventListener('load', () => { img.style.display = ''; fallback.style.display = 'none'; });
        thumb.append(img, fallback, badge, stripe);
      }

      const label = document.createElement('div');
      label.className   = 'lp-cb__name';
      label.textContent = entry.kind === 'dir' ? entry.item.name : entry.item.fileName;
      card.append(thumb, label);

      card.addEventListener('pointerenter', () => {
        if (entry.kind === 'file') onHoverAsset?.(entry.item);
      });

      card.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        if (e.ctrlKey || e.metaKey) {
          if (selected.has(key)) selected.delete(key);
          else selected.add(key);
        } else {
          selected.clear();
          selected.add(key);
        }
        refreshSelectionClasses();

        if (entry.kind !== 'file' || !onDragStart) return;
        const startX = e.clientX;
        const startY = e.clientY;
        let dragging = false;

        const move = (ev) => {
          if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) >= dragThresholdPx) {
            dragging = true;
            onDragStart({ item: entry.item, clientX: ev.clientX, clientY: ev.clientY });
          } else if (dragging) {
            onDragMove?.({ item: entry.item, clientX: ev.clientX, clientY: ev.clientY });
          }
        };
        const up = (ev, cancelled = false) => {
          globalThis.removeEventListener('pointermove', move);
          globalThis.removeEventListener('pointerup', onUp);
          globalThis.removeEventListener('pointercancel', onCancel);
          if (dragging) onDragEnd?.({ item: entry.item, clientX: ev.clientX, clientY: ev.clientY, cancelled });
        };
        const onUp     = (ev) => up(ev, false);
        const onCancel = (ev) => up(ev, true);
        globalThis.addEventListener('pointermove', move);
        globalThis.addEventListener('pointerup', onUp);
        globalThis.addEventListener('pointercancel', onCancel);
      });

      card.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (entry.kind === 'dir') navigateTo(entry.item.logicalPath);
        else onActivate?.(entry.item);
      });

      cardByKey.set(key, card);
      grid.append(card);
    }

    refreshSelectionClasses();
  }

  // Rubber-band marquee selection inside gridWrap
  gridWrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const rect   = gridWrap.getBoundingClientRect();
    const startX = e.clientX - rect.left + gridWrap.scrollLeft;
    const startY = e.clientY - rect.top  + gridWrap.scrollTop;
    const add    = e.ctrlKey || e.metaKey;
    const base   = add ? new Set(selected) : new Set();
    let started  = false;

    const move = (ev) => {
      const curX = ev.clientX - rect.left + gridWrap.scrollLeft;
      const curY = ev.clientY - rect.top  + gridWrap.scrollTop;
      if (!started && Math.hypot(curX - startX, curY - startY) < 4) return;
      started = true;
      const x1 = Math.min(startX, curX);
      const y1 = Math.min(startY, curY);
      const x2 = Math.max(startX, curX);
      const y2 = Math.max(startY, curY);
      marqueeEl.style.display = '';
      marqueeEl.style.left    = `${x1}px`;
      marqueeEl.style.top     = `${y1}px`;
      marqueeEl.style.width   = `${x2 - x1}px`;
      marqueeEl.style.height  = `${y2 - y1}px`;

      selected.clear();
      for (const k of base) selected.add(k);
      for (const [k, card] of cardByKey) {
        const l = card.offsetLeft;
        const t = card.offsetTop;
        const r = l + card.offsetWidth;
        const b = t + card.offsetHeight;
        if (l <= x2 && r >= x1 && t <= y2 && b >= y1) selected.add(k);
      }
      refreshSelectionClasses();
    };

    const up = () => {
      globalThis.removeEventListener('pointermove', move);
      globalThis.removeEventListener('pointerup', up);
      globalThis.removeEventListener('pointercancel', up);
      marqueeEl.style.display = 'none';
      if (!started && !add) {
        selected.clear();
        refreshSelectionClasses();
      }
    };

    globalThis.addEventListener('pointermove', move);
    globalThis.addEventListener('pointerup', up);
    globalThis.addEventListener('pointercancel', up);
  });

  return {
    root,
    setContent({ tree, assets }) {
      rootTree  = tree;
      allAssets = assets ?? [];
      if (!findNode(rootTree, currentPath)) currentPath = '';
      renderTree();
      renderCrumbs();
      renderGrid();
      backBtn.disabled = navIndex <= 0;
      fwdBtn.disabled  = navIndex >= navHistory.length - 1;
    },
    setThumbnail(logicalPath, url) {
      thumbnails.set(logicalPath, url);
      const img = cardImgs.get(logicalPath);
      if (img) img.src = url;
    },
    dispose() {
      root.remove();
    },
  };
}
