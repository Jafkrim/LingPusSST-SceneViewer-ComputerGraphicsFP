import defaultUiSettings from '@/config/uiSettings.json';
import {
  collectSectionFactories,
  makeSectionCollapsible,
} from '@/ui/panels/shared/sectionHost.js';

const sectionModules = import.meta.glob('./renderSections/*.js', { eager: true });

export class RenderPanel {
  constructor({ eventBus, config = defaultUiSettings }) {
    this.eventBus = eventBus;
    this.config = config;

    this.el = document.createElement('div');
    this.el.className = 'hud-ed__tab-pane hud-render-panel';

    this._sections = collectSectionFactories(sectionModules, this.config).map(
      ({ title, createSection }) => {
        const instance = createSection({ eventBus: this.eventBus, config: this.config });
        const collapseCtrl = instance?.el
          ? makeSectionCollapsible(instance.el, { title, collapsed: true })
          : null;
        return { title, collapseCtrl, ...instance };
      }
    );

    for (const section of this._sections) {
      if (section.el) {
        this.el.appendChild(section.el);
      }
    }
  }

  applyConfig(nextConfig = {}) {
    this.config = nextConfig;
    for (const section of this._sections) {
      section.applyConfig?.(nextConfig);
    }
  }

  render() {
    for (const section of this._sections) {
      section.render?.();
    }
  }

  setActive(active) {
    this.el.style.display = active ? 'flex' : 'none';
  }

  mount(parent) {
    parent.appendChild(this.el);
    this.render();
  }

  dispose() {
    for (const section of this._sections) {
      section.dispose?.();
    }
    this._sections = [];
    this.el.remove();
  }
}
