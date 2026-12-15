import '../style/widget.css';

// Hierarchy outliner tree supporting collapsible sections, Ctrl/Shift multi-select, double-click focus, and sibling drag-reorder.
export function treeCreate({
  emptyText      = 'Empty scene',
  baseIndentPx   = 6,
  depthIndentPx  = 14,
  caretExpanded  = '▾',
  caretCollapsed = '▸',
  onSelect       = null,
  onFocusItem    = null,
  canReorder     = null,
  onReorder      = null,
} = {}) {
  const root = document.createElement('div');
  root.className = 'lp-tree';

  const collapsed = new Set();
  const rowsById  = new Map();
  let nodesCache  = [];
  let flatIds     = [];
  let selectedIds = [];
  let anchorId    = null;
  let dragIds     = [];
  let dropTarget  = null;

  function render() {
    rowsById.clear();
    flatIds = [];
    root.replaceChildren();

    if (!nodesCache.length) {
      const empty = document.createElement('div');
      empty.className = 'lp-tree__empty';
      empty.textContent = emptyText;
      root.append(empty);
      return;
    }

    const buildRows = (list, depth) => {
      for (const node of list) {
        if (node.entityId) flatIds.push(node.entityId);
        const row = document.createElement('div');
        row.className = 'lp-tree__row';
        row.style.paddingLeft = `${baseIndentPx + depth * depthIndentPx}px`;

        if (node.entityId) {
          rowsById.set(node.entityId, { row, node });
          if (selectedIds.includes(node.entityId)) row.classList.add('is-selected');
          row.draggable = true;
        }

        const hasKids = Array.isArray(node.children) && node.children.length > 0;
        const caret   = document.createElement('span');
        caret.className = 'lp-tree__caret';
        if (hasKids) {
          caret.textContent = collapsed.has(node.key) ? caretCollapsed : caretExpanded;
          caret.addEventListener('click', (e) => {
            e.stopPropagation();
            if (collapsed.has(node.key)) collapsed.delete(node.key);
            else collapsed.add(node.key);
            render();
          });
        }

        const label = document.createElement('span');
        label.className   = 'lp-tree__label';
        label.textContent = node.label;
        if (node.muted) row.classList.add('is-muted');

        row.append(caret, label);

        if (node.entityId) {
          row.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = node.entityId;
            let next = [id];
            if (e.shiftKey && anchorId && flatIds.includes(anchorId) && flatIds.includes(id)) {
              const a = flatIds.indexOf(anchorId);
              const b = flatIds.indexOf(id);
              const lo = Math.min(a, b);
              const hi = Math.max(a, b);
              next = flatIds.slice(lo, hi + 1);
            } else if (e.ctrlKey || e.metaKey) {
              next = selectedIds.includes(id)
                ? selectedIds.filter((x) => x !== id)
                : [...selectedIds, id];
              anchorId = id;
            } else {
              anchorId = id;
            }
            onSelect?.(next);
          });

          row.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            onSelect?.([node.entityId]);
            onFocusItem?.(node.entityId);
          });

          row.addEventListener('dragstart', (e) => {
            const group = selectedIds.includes(node.entityId) ? selectedIds : [node.entityId];
            if (canReorder && !canReorder(group)) { e.preventDefault(); return; }
            dragIds = group;
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', group.join(','));
          });

          row.addEventListener('dragover', (e) => {
            if (!dragIds.length || dragIds.includes(node.entityId)) return;
            e.preventDefault();
            const rect  = row.getBoundingClientRect();
            const after = e.clientY > rect.top + rect.height * 0.5;
            for (const { row: r } of rowsById.values()) r.classList.remove('is-drop-before', 'is-drop-after');
            row.classList.add(after ? 'is-drop-after' : 'is-drop-before');
            dropTarget = { targetId: node.entityId, after };
          });

          row.addEventListener('dragleave', () => row.classList.remove('is-drop-before', 'is-drop-after'));

          row.addEventListener('drop', (e) => {
            e.preventDefault();
            for (const { row: r } of rowsById.values()) r.classList.remove('is-drop-before', 'is-drop-after');
            if (dragIds.length && dropTarget) {
              onReorder?.(dragIds, dropTarget.targetId, { after: dropTarget.after });
            }
            dragIds = [];
            dropTarget = null;
          });

          row.addEventListener('dragend', () => {
            for (const { row: r } of rowsById.values()) r.classList.remove('is-drop-before', 'is-drop-after');
            dragIds = [];
            dropTarget = null;
          });
        }

        root.append(row);
        if (hasKids && !collapsed.has(node.key)) buildRows(node.children, depth + 1);
      }
    };

    buildRows(nodesCache, 0);
  }

  return {
    root,
    setNodes(nodes = []) {
      nodesCache = nodes;
      render();
    },
    setSelected(ids = []) {
      selectedIds = [...ids];
      for (const [id, { row }] of rowsById) row.classList.toggle('is-selected', selectedIds.includes(id));
    },
    dispose() {
      rowsById.clear();
      root.remove();
    },
  };
}
