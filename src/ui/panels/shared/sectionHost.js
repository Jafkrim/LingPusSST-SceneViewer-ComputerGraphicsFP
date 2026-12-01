/**
 * Shared host for panels that auto-discover their parts via `import.meta.glob`
 * (SettingsPanel, InspectorPanel, RenderPanel, EditorPanel tabs).
 *
 * Dropping a module into a panel's target folder is all it takes to add a part; nothing is registered by
 * hand. Parts are always listed A-Z by title.
 *
 * A section module exports `createSection({ eventBus, config, ...deps })` and optionally
 * `title` | `getTitle(config)` and `supports(selection)`.
 */

const compareAlpha = (a, b) =>
  a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

/** Sorts entries A-Z by `key(entry)`, falling back to the module path for a stable order. */
export function sortAlphabetically(entries, key) {
  return [...entries].sort(
    (a, b) => compareAlpha(key(a), key(b)) || compareAlpha(a.path, b.path)
  );
}

/** Turns a glob result into `{ path, title, supports, createSection }` entries, sorted A-Z by title. */
export function collectSectionFactories(modules, config) {
  const entries = Object.entries(modules)
    .map(([path, mod]) => {
      const title =
        typeof mod.getTitle === 'function'
          ? mod.getTitle(config)
          : typeof mod.title === 'string' && mod.title.trim()
            ? mod.title.trim()
            : path;
      return {
        path,
        title,
        supports: typeof mod.supports === 'function' ? mod.supports : null,
        createSection: mod.createSection,
      };
    })
    .filter((entry) => typeof entry.createSection === 'function');

  return sortAlphabetically(entries, (entry) => entry.title);
}

/**
 * Instantiates every discovered section of a panel and owns their lifecycle, so panels only
 * describe *where* their sections live and *what* they get injected.
 *
 * `collapsedMap` maps section title -> collapsed state; sections default to collapsed.
 */
export class SectionHost {
  constructor({ modules, config, deps = {}, collapsedMap = {} }) {
    this.sections = collectSectionFactories(modules, config).map(
      ({ title, supports, createSection }) => {
        const instance = createSection({ ...deps, config });
        const collapsed = Object.prototype.hasOwnProperty.call(collapsedMap, title)
          ? Boolean(collapsedMap[title])
          : true;
        const collapseCtrl = instance?.el ? makeSectionCollapsible(instance.el, { title, collapsed }) : null;
        return { title, supports, collapseCtrl, ...instance };
      }
    );
  }

  appendTo(parentEl) {
    for (const section of this.sections) {
      if (section.el) parentEl.appendChild(section.el);
    }
  }

  /** Calls `method` on every section that implements it. */
  call(method, ...args) {
    for (const section of this.sections) section[method]?.(...args);
  }

  collapseAll() {
    for (const section of this.sections) section.collapseCtrl?.setCollapsed?.(true);
  }

  dispose() {
    this.call('dispose');
    this.sections = [];
  }
}

/**
 * Wraps a section's children in a collapsible body and makes its title a toggle button.
 * Returns `{ setCollapsed(next) }`, or `null` when the section has no header slot.
 */
export function makeSectionCollapsible(groupEl, { title, collapsed = false } = {}) {
  const headerSlot =
    groupEl.querySelector('.hud-settings__section-head') ??
    groupEl.querySelector('.hud-ed__group-title');
  const titleEl = groupEl.querySelector('.hud-ed__group-title');
  if (!headerSlot || !titleEl) return null;

  const bodyEl = document.createElement('div');
  bodyEl.className = 'hud-ed__group-body';

  for (const child of [...groupEl.children].filter((child) => child !== headerSlot)) {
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
