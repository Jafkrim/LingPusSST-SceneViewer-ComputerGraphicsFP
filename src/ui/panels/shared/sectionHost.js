/**
 * Shared helpers for panels that auto-discover their sub-sections via `import.meta.glob`
 * (InspectorPanel, RenderPanel, SettingsPanel).
 *
 * A section module exports: `createSection({ eventBus, config })` and optionally
 * `title` | `getTitle(config)`, `order` (default 100) and `supports(selection)`.
 */

export const DEFAULT_SECTION_ORDER = 100;

/** Turns a glob result into sorted `{ path, title, order, supports, createSection }` entries. */
export function collectSectionFactories(modules, config) {
  return Object.entries(modules)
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
        order: Number.isFinite(mod.order) ? mod.order : DEFAULT_SECTION_ORDER,
        supports: typeof mod.supports === 'function' ? mod.supports : null,
        createSection: mod.createSection,
      };
    })
    .filter((entry) => typeof entry.createSection === 'function')
    .sort(
      (a, b) =>
        a.order - b.order || a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
    );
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
