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
import { InspectorPanel } from '@/ui/panels/inspectorPanel.js';
import { RenderPanel } from '@/ui/panels/renderPanel.js';

const ED_SETTINGS = toolSettings.editorPanel;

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
    this.activeTab = edCfg.activeTab === 'render' ? 'render' : 'inspector';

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

    this._inspectorTabBtn = document.createElement('button');
    this._inspectorTabBtn.type = 'button';
    this._inspectorTabBtn.className = 'hud-ed__tab-btn';
    this._inspectorTabBtn.textContent = ED_SETTINGS.tabs.inspector;
    this._inspectorTabBtn.addEventListener('click', () => this.setActiveTab('inspector'));

    this._renderTabBtn = document.createElement('button');
    this._renderTabBtn.type = 'button';
    this._renderTabBtn.className = 'hud-ed__tab-btn';
    this._renderTabBtn.textContent = ED_SETTINGS.tabs.render;
    this._renderTabBtn.addEventListener('click', () => this.setActiveTab('render'));

    this._tabsBar.append(this._inspectorTabBtn, this._renderTabBtn);
    this.el.appendChild(this._tabsBar);

    this._tabContentEl = document.createElement('div');
    this._tabContentEl.className = 'hud-ed__content';

    this.inspectorPanel = new InspectorPanel({ eventBus, config: this.config });
    this.renderPanel = new RenderPanel({ eventBus, config: this.config });

    this.inspectorPanel.mount(this._tabContentEl);
    this.renderPanel.mount(this._tabContentEl);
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

  _syncTabs() {
    const isInspector = this.activeTab === 'inspector';
    this._inspectorTabBtn.classList.toggle('is-active', isInspector);
    this._renderTabBtn.classList.toggle('is-active', !isInspector);
    this.inspectorPanel.setActive(isInspector);
    this.renderPanel.setActive(!isInspector);
  }

  _emitChanged() {
    this.eventBus?.emit?.('ui:editorPanelChanged', {
      widthPx: this.widthPx,
      hierarchyHeightPx: this.hierarchyHeightPx,
      activeTab: this.activeTab,
    });
  }

  setActiveTab(tab) {
    const next = tab === 'render' ? 'render' : 'inspector';
    if (this.activeTab === next) return;
    this.activeTab = next;
    this.config.editorPanel.activeTab = next;
    this._syncTabs();
    this._emitChanged();
  }

  applyConfig(edCfg = {}) {
    if (typeof edCfg.widthPx === 'number') this.widthPx = edCfg.widthPx;
    if (typeof edCfg.hierarchyHeightPx === 'number') this.hierarchyHeightPx = edCfg.hierarchyHeightPx;
    if (edCfg.activeTab === 'inspector' || edCfg.activeTab === 'render') {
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
    this.inspectorPanel.dispose();
    this.renderPanel.dispose();
    this.el.remove();
  }
}
