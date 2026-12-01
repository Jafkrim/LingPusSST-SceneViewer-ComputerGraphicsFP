import toolSettings from '@/config/toolSettings.json';
import defaultKeybinds from '@/config/keybinds.json';
import { eventMatchesPointerCombo } from '@/utils/keyLabels.js';
import { makeUniqueSceneName } from '@/utils/sceneName.js';

const H_SETTINGS = toolSettings.hierarchyPanel;
const EXCLUDED_HIERARCHY_NAMES = new Set(H_SETTINGS.excludedNames);
const DISPLAY_NAME_OVERRIDES = Object.freeze(H_SETTINGS.displayNameOverrides);
const AUTO_EXPAND_NAMES = new Set(H_SETTINGS.autoExpandNames);

function extractSelectionIds(payload = {}) {
  const list = Array.isArray(payload.objects)
    ? payload.objects
    : payload.object
      ? [payload.object]
      : [];
  return new Set(list.map((o) => o?.uuid).filter(Boolean));
}

export class HierarchyPanel {
  constructor({ eventBus, sceneManager = null }) {
    this.eventBus = eventBus;
    this.sceneManager = sceneManager;

    this._expandedIds = new Set();
    this._autoExpandedRoots = new Set();
    this._selectedIds = new Set();
    this._selectedOrder = [];
    this._anchorObject = null;
    this._rowObjects = [];
    this._drag = null;
    this._keybinds = {
      'selection.additive': defaultKeybinds['selection.additive'],
      'selection.range': defaultKeybinds['selection.range'],
    };

    this.el = document.createElement('div');
    this.el.className = 'hud-ed__hierarchy';

    this._headerEl = document.createElement('div');
    this._headerEl.className = 'hud-panel__header hud-ed__section-header';

    const titleEl = document.createElement('span');
    titleEl.textContent = H_SETTINGS.title;
    this._headerEl.append(titleEl);

    this._treeEl = document.createElement('nav');
    this._treeEl.className = 'hud-ed__tree';

    this.el.append(this._headerEl, this._treeEl);

    // Dropping on empty space below the rows sends the dragged entities to the bottom of their container.
    this._treeEl.addEventListener('dragover', (e) => {
      if (!this._drag || e.target !== this._treeEl) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      this._clearDropMarks();
      this._treeEl.classList.add('is-drop-end');
    });
    this._treeEl.addEventListener('dragleave', (e) => {
      if (e.target === this._treeEl) this._treeEl.classList.remove('is-drop-end');
    });
    this._treeEl.addEventListener('drop', (e) => {
      const drag = this._drag;
      this._treeEl.classList.remove('is-drop-end');
      if (!drag || e.target !== this._treeEl) return;
      e.preventDefault();
      this.sceneManager.reorderEntities(drag.objects, null);
      this._endDrag();
      this.render();
    });

    const onSelectionUpdated = (payload) => {
      this._selectedIds = extractSelectionIds(payload);
      this._selectedOrder = Array.isArray(payload?.objects)
        ? payload.objects
        : payload?.object
          ? [payload.object]
          : [];
      this.render();
    };

    const applyKeybinds = (map = {}) => {
      for (const key of Object.keys(this._keybinds)) {
        if (Object.prototype.hasOwnProperty.call(map, key)) this._keybinds[key] = map[key];
      }
    };

    this._unsubs = [
      this.eventBus?.on?.('scene:hierarchyChanged', () => this.render()),
      this.eventBus?.on?.('scene:new', () => this.resetToDefault()),
      this.eventBus?.on?.('scene:changed', () => this.render()),
      this.eventBus?.on?.('scene:entityAdded', () => {
        if (this.sceneManager?.worldGroup) {
          this._expandedIds.add(this.sceneManager.worldGroup.uuid);
        }
        this.render();
      }),
      this.eventBus?.on?.('scene:entityRemoved', () => this.render()),
      this.eventBus?.on?.('scene:objectAdded', () => this.render()),
      this.eventBus?.on?.('scene:objectRemoved', () => this.render()),
      this.eventBus?.on?.('scene:selectionChanged', onSelectionUpdated),
      this.eventBus?.on?.('selection:changed', onSelectionUpdated),
      this.eventBus?.on?.('settings:keybindsChanged', ({ keybinds } = {}) => applyKeybinds(keybinds)),
      this.eventBus?.on?.('config:loaded', ({ fileName, data } = {}) => {
        if (fileName === 'keybinds.json') applyKeybinds(data);
      }),
    ].filter(Boolean);
  }

  /** Back to first-launch state: collapsed-state memory, anchors, and drag state are cleared. */
  resetToDefault() {
    this._expandedIds.clear();
    this._autoExpandedRoots.clear();
    this._selectedIds.clear();
    this._selectedOrder = [];
    this._anchorObject = null;
    this._drag = null;
    this._treeEl.scrollTop = 0;
    this.render();
  }

  _toggleExpanded(nodeId) {
    if (this._expandedIds.has(nodeId)) {
      this._expandedIds.delete(nodeId);
    } else {
      this._expandedIds.add(nodeId);
    }
    this.render();
  }

  _isContainerObject(obj) {
    return (
      obj === this.sceneManager?.scene ||
      obj === this.sceneManager?.worldGroup ||
      obj === this.sceneManager?.lightingGroup ||
      AUTO_EXPAND_NAMES.has(obj?.name)
    );
  }

  _collectVisibleChildren(parent) {
    const out = [];
    const isEntityContainer =
      parent === this.sceneManager?.worldGroup || parent.name === 'WorldEntities';

    for (const child of parent.children ?? []) {
      if (
        child.userData?.isViewportGuide ||
        child.userData?.excludeFromHierarchy ||
        EXCLUDED_HIERARCHY_NAMES.has(child.name)
      ) {
        continue;
      }

      const rawName = child.name || child.type || H_SETTINGS.fallbackObjectName;
      const label = DISPLAY_NAME_OVERRIDES[rawName] ?? rawName;

      if (AUTO_EXPAND_NAMES.has(rawName) && !this._autoExpandedRoots.has(child.uuid)) {
        this._autoExpandedRoots.add(child.uuid);
        this._expandedIds.add(child.uuid);
      }

      // Keep author-internal GLTF/prefab subtrees collapsed under their entity root.
      const children =
        isEntityContainer || child.userData?.hideChildrenInHierarchy
          ? []
          : this._collectVisibleChildren(child);

      out.push({
        id: child.uuid,
        label,
        object: child,
        parent,
        children,
      });
    }

    // Order is the real container order (new entities append at the bottom); users reorder by dragging.
    // The two top-level containers have a fixed display position: Lighting on top, World at the bottom.
    if (parent === this.sceneManager?.scene) {
      const rank = (node) => {
        if (node.object === this.sceneManager?.lightingGroup) return 0;
        if (node.object === this.sceneManager?.worldGroup) return 2;
        return 1;
      };
      out.sort((a, b) => rank(a) - rank(b)); // Array.prototype.sort is stable
    }
    return out;
  }

  _getRootNodes() {
    const scene = this.sceneManager?.scene ?? null;
    if (!scene) return [];

    if (!this._autoExpandedRoots.has(scene.uuid)) {
      this._autoExpandedRoots.add(scene.uuid);
      this._expandedIds.add(scene.uuid);
      if (this.sceneManager?.worldGroup) {
        this._expandedIds.add(this.sceneManager.worldGroup.uuid);
      }
      for (const child of scene.children ?? []) {
        if (AUTO_EXPAND_NAMES.has(child.name)) {
          this._expandedIds.add(child.uuid);
        }
      }
    }

    return [
      {
        id: scene.uuid,
        label: scene.name || H_SETTINGS.fallbackRootName,
        object: scene,
        children: this._collectVisibleChildren(scene),
      },
    ];
  }

  _handleRowClick(e, node) {
    const isRange = eventMatchesPointerCombo(this._keybinds['selection.range'], e);
    const additiveCombo = this._keybinds['selection.additive'];
    const isAdditive =
      !isRange && (eventMatchesPointerCombo(additiveCombo, e) || Boolean(e.ctrlKey || e.metaKey));

    if (isRange && !this._isContainerObject(node.object)) {
      const rows = this._rowObjects;
      const anchor =
        this._anchorObject && rows.includes(this._anchorObject)
          ? this._anchorObject
          : [...this._selectedOrder].reverse().find((o) => rows.includes(o)) ?? null;
      const from = anchor ? rows.indexOf(anchor) : -1;
      const to = rows.indexOf(node.object);
      if (from !== -1 && to !== -1) {
        const [lo, hi] = from < to ? [from, to] : [to, from];
        const rangeObjects = rows.slice(lo, hi + 1);
        // Keep the clicked row last so it becomes the primary selection.
        const ordered = to >= from ? rangeObjects : [...rangeObjects].reverse();
        this._anchorObject = anchor;
        this.eventBus?.emit?.('selection:requestSetSelection', {
          objects: ordered,
          additive: Boolean(e.ctrlKey || e.metaKey),
        });
        return;
      }
    }

    this._anchorObject = this._isContainerObject(node.object) ? null : node.object;
    this.eventBus?.emit?.('selection:requestSelect', {
      object: node.object,
      additive: isAdditive,
    });
  }

  _startInlineRename(textEl, node) {
    const obj = node.object;
    if (!obj) return;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'hud-cb__tree-rename';
    input.value = obj.name || node.label;

    let finished = false;
    const finish = (commit) => {
      if (finished) return;
      finished = true;
      const requested = input.value.trim();
      if (commit && requested && requested !== obj.name) {
        const trimmed = this.sceneManager?.scene
          ? makeUniqueSceneName(this.sceneManager.scene, requested, { exclude: obj })
          : requested;
        obj.name = trimmed;
        if (obj.userData?.entityMeta) {
          obj.userData.entityMeta.name = trimmed;
        }
        this.eventBus?.emit?.('scene:changed', {
          reason: 'rename',
          id: obj.userData?.entityId ?? obj.uuid,
          name: trimmed,
        });
      }
      this.render();
    };

    input.addEventListener('click', (ev) => ev.stopPropagation());
    input.addEventListener('dblclick', (ev) => ev.stopPropagation());
    input.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') {
        finish(true);
      } else if (ev.key === 'Escape') {
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));

    textEl.replaceWith(input);
    input.focus();
    input.select();
  }

  render() {
    const roots = this._getRootNodes();
    this._treeEl.innerHTML = '';

    if (roots.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hud-ed__empty';
      empty.textContent = H_SETTINGS.emptyText;
      this._treeEl.appendChild(empty);
      return;
    }

    this._rowObjects = [];
    const renderBranch = (nodes, depth) => {
      for (const node of nodes) {
        const hasChildren = node.children.length > 0;
        const isExpanded = hasChildren && this._expandedIds.has(node.id);
        const isActive = this._selectedIds.has(node.id);

        const row = document.createElement('div');
        row.setAttribute('role', 'treeitem');
        row.tabIndex = -1;
        row.className = `hud-cb__tree-item${isActive ? ' is-active' : ''}`;
        row.style.paddingLeft = `calc(${H_SETTINGS.baseIndentPx + depth * H_SETTINGS.depthIndentPx}px * var(--ui-scale, 1))`;

        const caret = document.createElement('span');
        caret.className = 'hud-cb__tree-caret';
        caret.textContent = hasChildren
          ? isExpanded
            ? H_SETTINGS.caretExpanded
            : H_SETTINGS.caretCollapsed
          : '';
        caret.addEventListener('click', (e) => {
          e.stopPropagation();
          if (hasChildren) this._toggleExpanded(node.id);
        });

        const text = document.createElement('span');
        text.textContent = node.label;

        row.append(caret, text);

        if (!this._isContainerObject(node.object)) {
          this._rowObjects.push(node.object);
        }

        row.addEventListener('click', (e) => this._handleRowClick(e, node));
        this._bindRowDrag(row, node);

        row.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          if (this._isContainerObject(node.object)) {
            if (hasChildren) this._toggleExpanded(node.id);
            return;
          }
          this._startInlineRename(text, node);
        });

        this._treeEl.appendChild(row);

        if (isExpanded) {
          renderBranch(node.children, depth + 1);
        }
      }
    };

    renderBranch(roots, 0);
  }

  // ---- Drag-to-reorder (selected entities only; Lighting and World never mix) ----

  _isReorderableNode(node) {
    const obj = node.object;
    return Boolean(obj?.userData?.entityId) && this.sceneManager?.canReorder?.([obj]);
  }

  /** Objects that would move: the current selection if the dragged row is part of it, otherwise just that row. */
  _resolveDragObjects(node) {
    const selected = this._selectedOrder.filter((o) => o?.userData?.entityId);
    return this._selectedIds.has(node.id) && selected.length > 0 ? selected : [node.object];
  }

  _clearDropMarks() {
    for (const el of this._treeEl.querySelectorAll('.is-drop-before, .is-drop-after, .is-drop-end')) {
      el.classList.remove('is-drop-before', 'is-drop-after', 'is-drop-end');
    }
  }

  _endDrag() {
    this._drag = null;
    this._clearDropMarks();
    for (const el of this._treeEl.querySelectorAll('.is-dragging')) el.classList.remove('is-dragging');
  }

  _bindRowDrag(row, node) {
    if (this._isReorderableNode(node)) {
      row.draggable = true;

      row.addEventListener('dragstart', (e) => {
        const objects = this._resolveDragObjects(node);
        // Mixed Lighting + World (or non-entity) selections cannot be reordered.
        if (!this.sceneManager?.canReorder?.(objects)) {
          e.preventDefault();
          return;
        }
        this._drag = { objects, parent: objects[0].parent };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', objects.map((o) => o.name).join(', '));
        row.classList.add('is-dragging');
      });

      row.addEventListener('dragend', () => this._endDrag());
    }

    row.addEventListener('dragover', (e) => {
      const drag = this._drag;
      if (!drag) return;
      const target = node.object;
      if (target.parent !== drag.parent || !target.userData?.entityId || drag.objects.includes(target)) {
        e.dataTransfer.dropEffect = 'none';
        this._clearDropMarks();
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const rect = row.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      this._clearDropMarks();
      row.classList.add(after ? 'is-drop-after' : 'is-drop-before');
    });

    row.addEventListener('drop', (e) => {
      const drag = this._drag;
      if (!drag) return;
      const target = node.object;
      if (target.parent !== drag.parent || drag.objects.includes(target)) return;
      e.preventDefault();
      const rect = row.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      this.sceneManager.reorderEntities(drag.objects, target, { after });
      this._endDrag();
      this.render();
    });
  }

  mount(parent) {
    parent.appendChild(this.el);
    this.render();
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this.el.remove();
  }
}
