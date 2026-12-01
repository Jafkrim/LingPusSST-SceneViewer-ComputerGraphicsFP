import defaultUiSettings from '@/config/uiSettings.json';
import { SectionHost } from '@/ui/panels/shared/sectionHost.js';
import { isEditableElement } from '@/ui/panels/shared/domHelpers.js';

const sectionModules = import.meta.glob('./settingSections/*.js', { eager: true });

export class SettingsPanel {
  constructor({ eventBus, themeManager, config = defaultUiSettings }) {
    this.eventBus = eventBus;
    this.themeManager = themeManager;
    this.config = config;
    this.visible = false;

    const panelCfg = {
      ...defaultUiSettings.settingsPanel,
      ...(this.config.settingsPanel ?? {}),
    };

    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'hud-settings-backdrop';
    this.backdropEl.setAttribute('data-ui-interactive', 'true');
    this.backdropEl.style.display = 'none';

    this.el = document.createElement('aside');
    this.el.className = 'hud-panel hud-settings hud-settings--modal';
    this.el.setAttribute('data-ui-interactive', 'true');
    this.el.style.display = 'none';
    this._applyModalMetrics(panelCfg);

    for (const evtName of ['pointerdown', 'mousedown', 'click', 'wheel']) {
      this.el.addEventListener(evtName, (e) => {
        if (evtName === 'click' && e.target instanceof HTMLElement && e.target.closest('select')) {
          e.stopPropagation();
          return;
        }
        if (evtName !== 'click') {
          e.stopPropagation();
        }
      });
    }

    this.el.addEventListener('contextmenu', (e) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    });

    this.el.addEventListener('selectstart', (e) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    });

    this.backdropEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    const header = document.createElement('div');
    header.className = 'hud-panel__header hud-settings__header';

    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'hud-settings__close';
    this.closeBtn.title = panelCfg.closeTitle;
    this.closeBtn.setAttribute('aria-label', panelCfg.closeTitle);
    this.closeBtn.textContent = panelCfg.closeLabel;
    this.closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.eventBus.emit('ui:closeSettings');
    });

    this.titleEl = document.createElement('span');
    this.titleEl.className = 'hud-panel__title';
    this.titleEl.textContent = panelCfg.title;

    header.append(this.titleEl, this.closeBtn);

    const body = document.createElement('div');
    body.className = 'hud-panel__body hud-settings__body';

    this._host = new SectionHost({
      modules: sectionModules,
      config: this.config,
      deps: { eventBus: this.eventBus, themeManager: this.themeManager },
    });
    this._host.appendTo(body);

    this.el.append(header, body);
    this.backdropEl.appendChild(this.el);

    this.backdropEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });

    this._onWindowKeyDown = (e) => {
      if (!this.visible || e.defaultPrevented) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.eventBus.emit('ui:closeSettings');
      }
    };
    window.addEventListener('keydown', this._onWindowKeyDown, false);
  }

  _applyModalMetrics(panelCfg) {
    this.el.style.setProperty('--settings-width', `${Number(panelCfg.widthPx)}px`);
    this.el.style.setProperty('--settings-min-height', `${Number(panelCfg.minHeightPx)}px`);
    this.el.style.setProperty('--settings-max-height', `${Number(panelCfg.maxHeightVh)}vh`);
  }

  applyConfig(nextConfig = {}) {
    this.config = nextConfig;
    const panelCfg = {
      ...defaultUiSettings.settingsPanel,
      ...(this.config.settingsPanel ?? {}),
    };
    this._applyModalMetrics(panelCfg);
    this.titleEl.textContent = panelCfg.title;
    this.closeBtn.textContent = panelCfg.closeLabel;
    this.closeBtn.title = panelCfg.closeTitle;
    this.closeBtn.setAttribute('aria-label', panelCfg.closeTitle);

    this._host.call('applyConfig', nextConfig);
  }

  render() {
    this._host.call('render');
  }

  mount(parent) {
    parent.appendChild(this.backdropEl);
    this.render();
    this.setVisible(false);
  }

  setVisible(next) {
    this.visible = Boolean(next);
    this.eventBus?.emit?.('ui:settingsVisibilityChanged', { visible: this.visible });
    this._host.collapseAll();
    this.backdropEl.style.display = this.visible ? 'flex' : 'none';
    this.el.style.display = this.visible ? 'flex' : 'none';
    if (this.visible) {
      this.render();
    }
  }

  toggle() {
    this.setVisible(!this.visible);
  }

  setUiScale(percent) {
    this._host.call('setUiScale', percent);
  }

  dispose() {
    window.removeEventListener('keydown', this._onWindowKeyDown, false);
    this._host.dispose();
    this.backdropEl.remove();
  }
}
