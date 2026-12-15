import { nameHumanize }     from '../../../shared/naming/nameHumanize.js';
import { dockLayoutCreate } from '../../../ui-kit/widget/dockLayoutCreate.js';
import { panelCreate }      from '../../../ui-kit/widget/panelCreate.js';

// Mounts editor panel plugins into their configured dock slot (top | right | bottom | overlay).
export function panelDock(mount, entries, log, options = {}) {
  const dock = dockLayoutCreate({
    sidebarWidthPx         : options.sidebarWidthPx ?? 300,
    contentBrowserHeightPx : options.contentBrowserHeightPx ?? 270,
    onResizeSidebar        : options.onResizeSidebar,
    onResizeBottom         : options.onResizeBottom,
  });

  mount.classList.add('lp-dock-host');
  mount.replaceChildren(dock.root);

  const elements  = new Map(); // id -> { el, slot }
  const visible   = { ...(options.panelsVisible ?? {}) };
  let hudHidden   = Boolean(options.hudHidden);

  const slotForPanel = {
    toolbar        : 'top',
    sidebar        : 'right',
    contentBrowser : 'bottom',
    stats          : 'overlay',
    viewportGizmo  : 'overlay',
  };

  for (const { handle, value } of entries) {
    try {
      const slot = value?.slot ?? slotForPanel[handle.file] ?? 'overlay';
      const content = typeof value?.build === 'function' ? value.build() : value;
      const el = slot === 'overlay' || value?.rawElement
        ? content
        : (value?.slot ? content : panelCreate({ title: value.title ?? nameHumanize(handle.file), children: [content] }));
      elements.set(handle.file, { el, slot });
      dock.mount(slot, el);
    } catch (error) {
      log.error(`panel "${handle.file}" build failed: ${error.message}`);
    }
  }

  function applyVisibility() {
    dock.setHudHidden(hudHidden);
    for (const [id, { el, slot }] of elements) {
      const shown = visible[id] !== false;
      el.style.display = shown ? '' : 'none';
      if (slot !== 'overlay') dock.setSlotVisible(slot, shown);
    }
    dock.syncVars();
  }
  applyVisibility();

  return {
    dock,
    elements,
    setPanelVisible(id, next) {
      visible[id] = Boolean(next);
      applyVisibility();
    },
    isPanelVisible : (id) => visible[id] !== false,
    setHudHidden(next) {
      hudHidden = Boolean(next);
      applyVisibility();
    },
    isHudHidden : () => hudHidden,
    dispose() {
      mount.classList.remove('lp-dock-host');
      dock.dispose();
    },
  };
}
