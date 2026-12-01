import defaultUiSettings from '@/config/uiSettings.json';
import { SectionHost } from '@/ui/panels/shared/sectionHost.js';

const sectionModules = import.meta.glob('./renderSections/*.js', { eager: true });

/** Editor tab id; the tab button label comes from `toolSettings.editorPanel.tabs[tabId]`. */
export const tabId = 'render';

export class RenderPanel {
  constructor({ eventBus, config = defaultUiSettings }) {
    this.eventBus = eventBus;
    this.config = config;

    this.el = document.createElement('div');
    this.el.className = 'hud-ed__tab-pane hud-render-panel';

    this._host = new SectionHost({
      modules: sectionModules,
      config: this.config,
      deps: { eventBus: this.eventBus },
      collapsedMap: this.config?.renderPanel?.collapsedSections,
    });
    this._host.appendTo(this.el);
  }

  applyConfig(nextConfig = {}) {
    this.config = nextConfig;
    this._host.call('applyConfig', nextConfig);
  }

  render() {
    this._host.call('render');
  }

  setActive(active) {
    this.el.style.display = active ? 'flex' : 'none';
  }

  mount(parent) {
    parent.appendChild(this.el);
    this.render();
  }

  dispose() {
    this._host.dispose();
    this.el.remove();
  }
}

export function createTab(deps) {
  return new RenderPanel(deps);
}
