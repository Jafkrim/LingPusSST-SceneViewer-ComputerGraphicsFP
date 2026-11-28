import defaultUiSettings from '@/config/uiSettings.json';

const sectionModules = import.meta.glob('./inspectorSections/*.js', { eager: true });

function getSortedSectionFactories(config) {
  return Object.entries(sectionModules)
    .map(([path, mod]) => {
      const resolvedTitle =
        typeof mod.getTitle === 'function'
          ? mod.getTitle(config)
          : typeof mod.title === 'string' && mod.title.trim()
            ? mod.title.trim()
            : path;
      return {
        path,
        title: resolvedTitle,
        order: Number.isFinite(mod.order) ? mod.order : 100,
        supports: typeof mod.supports === 'function' ? mod.supports : null,
        createSection: mod.createSection,
      };
    })
    .filter((entry) => typeof entry.createSection === 'function')
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
}

function makeSectionCollapsible(groupEl, { title, collapsed = false } = {}) {
  const headerSlot =
    groupEl.querySelector('.hud-settings__section-head') ??
    groupEl.querySelector('.hud-ed__group-title');
  const titleEl = groupEl.querySelector('.hud-ed__group-title');
  if (!headerSlot || !titleEl) return null;

  const bodyEl = document.createElement('div');
  bodyEl.className = 'hud-ed__group-body';

  const childrenToMove = [...groupEl.children].filter((child) => child !== headerSlot);
  for (const child of childrenToMove) {
    bodyEl.appendChild(child);
  }
  groupEl.appendChild(bodyEl);

  const labelText = titleEl.textContent.trim() || title;
  titleEl.textContent = '';
  titleEl.classList.add('hud-ed__group-title--collapsible');
  titleEl.setAttribute('role', 'button');
  titleEl.tabIndex = 0;

  const caretSpan = document.createElement('span');
  caretSpan.className = 'hud-ed__group-caret';

  const textSpan = document.createElement('span');
  textSpan.textContent = labelText;

  titleEl.append(caretSpan, textSpan);

  let isCollapsed = Boolean(collapsed);

  const sync = () => {
    caretSpan.textContent = isCollapsed ? '▸' : '▾';
    groupEl.classList.toggle('is-collapsed', isCollapsed);
    titleEl.setAttribute('aria-expanded', String(!isCollapsed));
  };

  const toggle = () => {
    isCollapsed = !isCollapsed;
    sync();
  };

  titleEl.addEventListener('click', (e) => {
    e.stopPropagation();
    toggle();
  });

  titleEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      toggle();
    }
  });

  sync();
  return {
    setCollapsed(next) {
      isCollapsed = Boolean(next);
      sync();
    },
  };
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

    const collapsedMap = this.config?.inspectorPanel?.collapsedSections ?? {};

    this._sections = getSortedSectionFactories(this.config).map(
      ({ title, supports, createSection }) => {
        const instance = createSection({ eventBus: this.eventBus, config: this.config });
        let collapseCtrl = null;
        if (instance?.el) {
          const defaultCollapsed = Object.prototype.hasOwnProperty.call(collapsedMap, title)
            ? Boolean(collapsedMap[title])
            : true;
          collapseCtrl = makeSectionCollapsible(instance.el, {
            title,
            collapsed: defaultCollapsed,
          });
        }
        return { title, supports, collapseCtrl, ...instance };
      }
    );

    this.el.append(this._blankEl, this._headerEl);
    for (const section of this._sections) {
      if (section.el) {
        this.el.appendChild(section.el);
      }
    }

    this._unsubs = [
      this.eventBus?.on?.('selection:changed', ({ objects, object } = {}) => {
        this._selectedObjects = Array.isArray(objects)
          ? objects
          : object
            ? [object]
            : [];
        this.render();
      }),
      this.eventBus?.on?.('scene:selectionChanged', ({ objects, object } = {}) => {
        const nextList = Array.isArray(objects)
          ? objects
          : object
            ? [object]
            : [];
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
      this.eventBus?.on?.('scene:changed', () => {
        if (this._selectedObjects.length > 0) {
          for (const section of this._sections) {
            section.syncValues?.(this._selectedObjects);
          }
        }
      }),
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

  render() {
    const inspCfg = this._getInspectorConfig();
    const count = this._selectedObjects.length;

    if (count === 0) {
      this._blankEl.textContent = inspCfg.emptyText;
      this._blankEl.style.display = '';
      this._headerEl.style.display = 'none';
      for (const section of this._sections) {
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

    for (const section of this._sections) {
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
    for (const section of this._sections) {
      section.applyConfig?.(nextConfig);
    }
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
    for (const section of this._sections) {
      section.dispose?.();
    }
    this._sections = [];
    this.el.remove();
  }
}
