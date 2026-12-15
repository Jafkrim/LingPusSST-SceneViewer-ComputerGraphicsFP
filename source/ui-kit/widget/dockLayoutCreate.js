import '../style/widget.css';
import { numberClamp } from '../../shared/math/numberClamp.js';

// 4-slot editor dock layout (top toolbar, right sidebar, bottom content browser, viewport overlays).
// Synchronizes --lp-dock-top / --lp-dock-right / --lp-dock-bottom CSS vars on documentElement so the WebGL viewport fits around docked panels cleanly.
export function dockLayoutCreate({
  sidebarWidthPx        = 300,
  contentBrowserHeightPx = 270,
  minSidebarPx          = 220,
  maxSidebarPx          = 560,
  minBottomPx           = 140,
  maxBottomPx           = 520,
  onResizeSidebar       = null,
  onResizeBottom        = null,
} = {}) {
  let sideWidth   = sidebarWidthPx;
  let bottomH     = contentBrowserHeightPx;
  let hudHidden   = false;
  let topShown    = true;
  let rightShown  = true;
  let bottomShown = true;

  const root = document.createElement('div');
  root.className = 'lp-dock-root';

  const topSlot     = document.createElement('div');
  topSlot.className = 'lp-dock-top';
  topSlot.dataset.lpInteractive = 'true';

  const rightSlot     = document.createElement('aside');
  rightSlot.className = 'lp-dock-right';
  rightSlot.dataset.lpInteractive = 'true';
  rightSlot.style.width = `${sideWidth}px`;

  const rightResizer     = document.createElement('div');
  rightResizer.className = 'lp-dock-split-v';
  rightSlot.append(rightResizer);

  const bottomSlot     = document.createElement('section');
  bottomSlot.className = 'lp-dock-bottom';
  bottomSlot.dataset.lpInteractive = 'true';
  bottomSlot.style.height = `${bottomH}px`;

  const bottomResizer     = document.createElement('div');
  bottomResizer.className = 'lp-dock-split-h';
  bottomSlot.append(bottomResizer);

  const overlaySlot     = document.createElement('div');
  overlaySlot.className = 'lp-dock-overlay';

  root.append(overlaySlot, bottomSlot, rightSlot, topSlot);

  const docStyle = globalThis.document?.documentElement?.style;
  const syncVars = () => {
    if (!docStyle) return;
    const t = (!hudHidden && topShown && topSlot.childElementCount > 0)
      ? `${Math.round(topSlot.getBoundingClientRect().height)}px` : '0px';
    const r = (!hudHidden && rightShown && rightSlot.childElementCount > 1)
      ? `${Math.round(rightSlot.getBoundingClientRect().width)}px` : '0px';
    const b = (!hudHidden && bottomShown && bottomSlot.childElementCount > 1)
      ? `${Math.round(bottomSlot.getBoundingClientRect().height)}px` : '0px';
    docStyle.setProperty('--lp-dock-top', t);
    docStyle.setProperty('--lp-dock-right', r);
    docStyle.setProperty('--lp-dock-bottom', b);
  };

  const uiScale = () => Number.parseFloat(globalThis.getComputedStyle(document.documentElement).getPropertyValue('--lp-ui-scale')) || 1;

  // Resizers
  const wireDrag = (handle, onMove) => {
    const onDown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = sideWidth;
      const startH = bottomH;
      const scale  = uiScale();
      const move = (ev) => {
        onMove({ dx: (ev.clientX - startX) / scale, dy: (ev.clientY - startY) / scale, startW, startH });
        syncVars();
      };
      const up = () => {
        globalThis.removeEventListener('pointermove', move);
        globalThis.removeEventListener('pointerup', up);
        globalThis.removeEventListener('pointercancel', up);
      };
      globalThis.addEventListener('pointermove', move);
      globalThis.addEventListener('pointerup', up);
      globalThis.addEventListener('pointercancel', up);
    };
    handle.addEventListener('pointerdown', onDown);
    return () => handle.removeEventListener('pointerdown', onDown);
  };

  const unsubR = wireDrag(rightResizer, ({ dx, startW }) => {
    sideWidth = Math.round(numberClamp(startW - dx, minSidebarPx, maxSidebarPx));
    rightSlot.style.width = `${sideWidth}px`;
    onResizeSidebar?.(sideWidth);
  });
  const unsubB = wireDrag(bottomResizer, ({ dy, startH }) => {
    bottomH = Math.round(numberClamp(startH - dy, minBottomPx, maxBottomPx));
    bottomSlot.style.height = `${bottomH}px`;
    onResizeBottom?.(bottomH);
  });

  const ro = new ResizeObserver(syncVars);
  ro.observe(topSlot);
  ro.observe(rightSlot);
  ro.observe(bottomSlot);

  function applyVisibility() {
    root.style.display      = hudHidden ? 'none' : '';
    topSlot.style.display    = topShown ? '' : 'none';
    rightSlot.style.display  = rightShown ? '' : 'none';
    bottomSlot.style.display = bottomShown ? '' : 'none';
    syncVars();
  }

  return {
    root,
    slots : { top: topSlot, right: rightSlot, bottom: bottomSlot, overlay: overlaySlot },
    mount(slot, el) {
      const target = { top: topSlot, right: rightSlot, bottom: bottomSlot, overlay: overlaySlot }[slot] ?? overlaySlot;
      target.append(el);
      syncVars();
    },
    setSlotVisible(slot, visible) {
      if (slot === 'top') topShown = Boolean(visible);
      else if (slot === 'right') rightShown = Boolean(visible);
      else if (slot === 'bottom') bottomShown = Boolean(visible);
      applyVisibility();
    },
    setHudHidden(next) {
      hudHidden = Boolean(next);
      applyVisibility();
    },
    syncVars,
    dispose() {
      unsubR();
      unsubB();
      ro.disconnect();
      if (docStyle) {
        docStyle.setProperty('--lp-dock-top', '0px');
        docStyle.setProperty('--lp-dock-right', '0px');
        docStyle.setProperty('--lp-dock-bottom', '0px');
      }
      root.remove();
    },
  };
}
