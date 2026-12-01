import defaultUiSettings from '@/config/uiSettings.json';
import toolSettings from '@/config/toolSettings.json';
import hudSettings from '@/config/hudSettings.json';
import { clamp } from '@/utils/math.js';
import {
  getBrowserZoom,
  getUiScale,
  preventNonInputTextSelection,
} from '@/ui/panels/shared/domHelpers.js';
import { HierarchyPanel } from '@/ui/panels/hierarchyPanel.js';
import { sortAlphabetically } from '@/ui/panels/shared/sectionHost.js';

const ED_SETTINGS = toolSettings.editorPanel;

/**
 * Tabs are auto-discovered: every module in `./editorTabs/` exporting `tabId` and `createTab(deps)` becomes
 * a tab, listed A-Z by label. Its label is `toolSettings.editorPanel.tabs[tabId]` (falls back to the id).
 */
const tabModules = import.meta.glob('./editorTabs/*.js', { eager: true });

function discoverTabDefs() {
  const defs = Object.entries(tabModules)
    .filter(([, mod]) => typeof mod.tabId === 'string' && typeof mod.createTab === 'function')
    .map(([path, mod]) => ({
      path,
      id: mod.tabId,
      label: ED_SETTINGS.tabs?.[mod.tabId] ?? mod.tabId,
      createTab: mod.createTab,
    }));
  return sortAlphabetically(defs, (def) => def.label);
}

export class EditorPanel {
  constructor({ eventBus, sceneManager = null, config = defaultUiSettings }) {
    this.eventBus = eventBus;
    this.sceneManager = sceneManager;
    this.config = config;

    const edCfg = {
      ...defaultUiSettings.editorPanel,
      ...(this.config.editorPanel ?? {}),
    };
    this.config.editorPanel = edCfg;

    this.visible = Boolean(this.config.panels?.editorVisible ?? true);
    this.widthPx = Number(edCfg.widthPx);
    this.hierarchyHeightPx = Number(edCfg.hierarchyHeightPx);
    this.hierarchyMinHeightPx = Number(edCfg.hierarchyMinHeightPx);
    this.hierarchyMaxHeightPx = Number(edCfg.hierarchyMaxHeightPx);
    this._tabDefs = discoverTabDefs();
    this.activeTab = this._resolveTabId(edCfg.activeTab);

    this.el = document.createElement('aside');
    this.el.className = 'hud-panel hud-editor-panel';
    this.el.setAttribute('data-ui-interactive', 'true');

    preventNonInputTextSelection(this.el);

    this.hierarchyPanel = new HierarchyPanel({ eventBus, sceneManager, config: this.config });
    this.hierarchyPanel.mount(this.el);

    this._resizerEl = document.createElement('div');
    this._resizerEl.className = 'hud-ed__resizer';
    this._disposeResize = this._bindHierarchyResize();
    this.el.appendChild(this._resizerEl);

    this._tabsBar = document.createElement('div');
    this._tabsBar.className = 'hud-ed__tabs';

    this._tabs = new Map();
    for (const def of this._tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hud-ed__tab-btn';
      btn.textContent = def.label;
      btn.addEventListener('click', () => this.setActiveTab(def.id));
      this._tabsBar.appendChild(btn);
      this._tabs.set(def.id, { def, btn, panel: null });
    }
    this.el.appendChild(this._tabsBar);

    this._tabContentEl = document.createElement('div');
    this._tabContentEl.className = 'hud-ed__content';

    for (const tab of this._tabs.values()) {
      tab.panel = tab.def.createTab({ eventBus, config: this.config });
      tab.panel.mount(this._tabContentEl);
    }
    this.el.appendChild(this._tabContentEl);

    this._syncDimensions();
    this._syncTabs();
  }

  _bindHierarchyResize() {
    let dragging = false;
    let startY = 0;
    let startHeight = 0;

    const onPointerMove = (e) => {
      if (!dragging) return;
      const scale = getUiScale(this.config);
      const bz = getBrowserZoom(hudSettings.browserZoom);
      const deltaLogical = ((e.clientY - startY) * bz) / scale;
      const panelLogicalHeight = this.el.getBoundingClientRect().height / scale;
      const maxAllowed = Math.min(
        this.hierarchyMaxHeightPx,
        Math.max(this.hierarchyMinHeightPx, panelLogicalHeight - ED_SETTINGS.minContentReservePx)
      );

      this.hierarchyHeightPx = Math.round(
        clamp(startHeight + deltaLogical, this.hierarchyMinHeightPx, maxAllowed)
      );
      this.config.editorPanel.hierarchyHeightPx = this.hierarchyHeightPx;
      this._syncDimensions();
    };

    const detachWindowListeners = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    const onPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      this._resizerEl.classList.remove('is-dragging');
      detachWindowListeners();
      this._emitChanged();
    };

    const onPointerDown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      startY = e.clientY;
      startHeight = this.hierarchyHeightPx;
      this._resizerEl.classList.add('is-dragging');
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    };

    this._resizerEl.addEventListener('pointerdown', onPointerDown);

    return () => {
      dragging = false;
      detachWindowListeners();
      this._resizerEl.removeEventListener('pointerdown', onPointerDown);
    };
  }

  _syncDimensions() {
    document.documentElement.style.setProperty('--ed-width', `${this.widthPx}px`);
    document.documentElement.style.setProperty('--ed-hierarchy-height', `${this.hierarchyHeightPx}px`);
    document.documentElement.style.setProperty(
      '--ed-dock-offset',
      this.visible ? `calc(${this.widthPx}px * var(--ui-scale, 1))` : '0px'
    );
    this.eventBus?.emit?.('ui:viewportLayoutChanged');
  }

  /** Returns `id` when it names a discovered tab, otherwise the configured default, otherwise the first tab. */
  _resolveTabId(id) {
    const ids = this._tabDefs.map((def) => def.id);
    if (ids.includes(id)) return id;
    const fallback = defaultUiSettings.editorPanel.activeTab;
    return ids.includes(fallback) ? fallback : (ids[0] ?? null);
  }

  _syncTabs() {
    for (const [id, tab] of this._tabs) {
      const isActive = id === this.activeTab;
      tab.btn.classList.toggle('is-active', isActive);
      tab.panel?.setActive?.(isActive);
    }
  }

  /** Forwards the full UI config to every tab (tabs read their own slice of it). */
  applyTabsConfig(uiConfig) {
    for (const tab of this._tabs.values()) tab.panel?.applyConfig?.(uiConfig);
  }

  _emitChanged() {
    this.eventBus?.emit?.('ui:editorPanelChanged', {
      widthPx: this.widthPx,
      hierarchyHeightPx: this.hierarchyHeightPx,
      activeTab: this.activeTab,
    });
  }

  setActiveTab(tab) {
    const next = this._resolveTabId(tab);
    if (this.activeTab === next) return;
    this.activeTab = next;
    this.config.editorPanel.activeTab = next;
    this._syncTabs();
    this._emitChanged();
  }

  applyConfig(edCfg = {}) {
    if (typeof edCfg.widthPx === 'number') this.widthPx = edCfg.widthPx;
    if (typeof edCfg.hierarchyHeightPx === 'number') this.hierarchyHeightPx = edCfg.hierarchyHeightPx;
    if (this._tabs.has(edCfg.activeTab)) {
      this.activeTab = edCfg.activeTab;
    }
    this._syncDimensions();
    this._syncTabs();
  }

  mount(parent) {
    parent.appendChild(this.el);
    this.setVisible(this.visible);
  }

  setVisible(next) {
    this.visible = Boolean(next);
    this.config.panels.editorVisible = this.visible;
    this.el.style.display = this.visible ? 'flex' : 'none';
    this._syncDimensions();
  }

  toggle() {
    this.setVisible(!this.visible);
  }

  dispose() {
    this._disposeResize?.();
    this._disposeResize = null;
    this.hierarchyPanel.dispose();
    for (const tab of this._tabs.values()) tab.panel?.dispose?.();
    this._tabs.clear();
    this.el.remove();
  }
}
