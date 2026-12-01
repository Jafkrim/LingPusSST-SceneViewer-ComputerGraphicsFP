import defaultUiSettings from '@/config/uiSettings.json';
import { SectionHost } from '@/ui/panels/shared/sectionHost.js';

const sectionModules = import.meta.glob('./inspectorSections/*.js', { eager: true });

/** Editor tab id; the tab button label comes from `toolSettings.editorPanel.tabs[tabId]`. */
export const tabId = 'inspector';

function normalizeSelectionList(payload = {}) {
  if (Array.isArray(payload.objects)) return payload.objects;
  return payload.object ? [payload.object] : [];
}

export class InspectorPanel {
  constructor({ eventBus, config = defaultUiSettings }) {
    this.eventBus = eventBus;
    this.config = config;
    this._selectedObjects = [];

    this.el = document.createElement('div');
    this.el.className = 'hud-ed__tab-pane hud-inspector-panel';

    this._blankEl = document.createElement('div');
    this._blankEl.className = 'hud-ed__blank';

    this._headerEl = document.createElement('div');
    this._headerEl.className = 'hud-insp__header';

    this._nameEl = document.createElement('span');
    this._nameEl.className = 'hud-insp__name';
    this._headerEl.appendChild(this._nameEl);

    this._host = new SectionHost({
      modules: sectionModules,
      config: this.config,
      deps: { eventBus: this.eventBus },
      collapsedMap: this.config?.inspectorPanel?.collapsedSections,
    });

    this.el.append(this._blankEl, this._headerEl);
    this._host.appendTo(this.el);

    this._unsubs = [
      this.eventBus?.on?.('selection:changed', (payload) => {
        this._selectedObjects = normalizeSelectionList(payload);
        this.render();
      }),
      this.eventBus?.on?.('scene:selectionChanged', (payload) => {
        const nextList = normalizeSelectionList(payload);
        const same =
          nextList.length === this._selectedObjects.length &&
          nextList.every((o, i) => o === this._selectedObjects[i]);
        if (!same) {
          this._selectedObjects = nextList;
          this.render();
        }
      }),
      this.eventBus?.on?.('scene:entityRemoved', ({ id } = {}) => {
        const next = this._selectedObjects.filter((o) => o?.userData?.entityId !== id);
        if (next.length !== this._selectedObjects.length) {
          this._selectedObjects = next;
          this.render();
        }
      }),
      // Gizmo drags fire `entity:transformUpdated` every pointer move; `scene:changed` fires on commit.
      this.eventBus?.on?.('scene:changed', () => this._syncSections()),
      this.eventBus?.on?.('entity:transformUpdated', () => this._syncSections()),
      this.eventBus?.on?.('theme:applied', () => {
        if (this._selectedObjects.length > 0) {
          this.render();
        }
      }),
    ].filter(Boolean);
  }

  _getInspectorConfig() {
    return {
      ...defaultUiSettings.inspectorPanel,
      ...(this.config?.inspectorPanel ?? {}),
    };
  }

  /** Pushes live values into every section for the current selection. */
  _syncSections() {
    if (this._selectedObjects.length === 0) return;
    this._host.call('syncValues', this._selectedObjects);
  }

  render() {
    const inspCfg = this._getInspectorConfig();
    const count = this._selectedObjects.length;

    if (count === 0) {
      this._blankEl.textContent = inspCfg.emptyText;
      this._blankEl.style.display = '';
      this._headerEl.style.display = 'none';
      for (const section of this._host.sections) {
        if (section.el) section.el.style.display = 'none';
      }
      return;
    }

    this._blankEl.style.display = 'none';
    this._headerEl.style.display = '';

    const isMulti = count > 1;
    const obj = isMulti ? null : this._selectedObjects[0];
    const headerTitle = isMulti ? `${count} objects selected` : obj.name || obj.type;
    this._nameEl.textContent = headerTitle;
    this._nameEl.title = headerTitle;

    for (const section of this._host.sections) {
      const supported = section.supports ? section.supports(this._selectedObjects) : true;
      if (section.el) {
        section.el.style.display = supported ? '' : 'none';
      }
      if (supported) {
        section.render?.(this._selectedObjects);
      }
    }
  }

  applyConfig(nextConfig = {}) {
    this.config = nextConfig;
    this._host.call('applyConfig', nextConfig);
    this.render();
  }

  setActive(active) {
    this.el.style.display = active ? 'flex' : 'none';
  }

  mount(parent) {
    parent.appendChild(this.el);
    this.render();
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this._host.dispose();
    this.el.remove();
  }
}

export function createTab(deps) {
  return new InspectorPanel(deps);
}
