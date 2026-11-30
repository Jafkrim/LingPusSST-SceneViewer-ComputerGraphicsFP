import previewSettings from '@/config/previewSettings.json';
import { getBrowserZoom } from '@/ui/panels/shared/domHelpers.js';

function rectsIntersect(a, b) {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

/**
 * Attaches rectangular marquee drag-selection to the Content Browser grid.
 * Returns a cleanup function that detaches active listeners.
 */
export function attachMarqueeSelection({
  gridEl,
  marqueeEl,
  getCardElements,
  getSelectedKeys,
  setSelectedKeys,
  onSyncSelection,
  onClearSelection,
  cfg = previewSettings.contentBrowser.marquee,
}) {
  let dragging = false;
  let moved = false;
  let startClientX = 0;
  let startClientY = 0;
  let baseSelection = new Set();

  const zoomBounds = {
    min: cfg.devicePixelRatioMin,
    max: cfg.devicePixelRatioMax,
  };

  const onPointerMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - startClientX;
    const dy = e.clientY - startClientY;
    if (!moved && Math.hypot(dx, dy) < cfg.dragThresholdPx) return;
    moved = true;

    const bz = getBrowserZoom(zoomBounds);
    const gridRect = gridEl.getBoundingClientRect();
    const selLeft = Math.min(startClientX, e.clientX);
    const selTop = Math.min(startClientY, e.clientY);
    const selRight = Math.max(startClientX, e.clientX);
    const selBottom = Math.max(startClientY, e.clientY);

    const clampedLeft = Math.max(gridRect.left, selLeft);
    const clampedTop = Math.max(gridRect.top, selTop);
    const clampedRight = Math.min(gridRect.right, selRight);
    const clampedBottom = Math.min(gridRect.bottom, selBottom);

    marqueeEl.style.display = 'block';
    marqueeEl.style.left = `${(clampedLeft - gridRect.left) * bz + gridEl.scrollLeft}px`;
    marqueeEl.style.top = `${(clampedTop - gridRect.top) * bz + gridEl.scrollTop}px`;
    marqueeEl.style.width = `${Math.max(0, (clampedRight - clampedLeft) * bz)}px`;
    marqueeEl.style.height = `${Math.max(0, (clampedBottom - clampedTop) * bz)}px`;

    const boxRect = {
      left: clampedLeft,
      top: clampedTop,
      right: clampedRight,
      bottom: clampedBottom,
    };

    const nextSelected = new Set(baseSelection);
    for (const [key, cardEl] of getCardElements().entries()) {
      if (rectsIntersect(boxRect, cardEl.getBoundingClientRect())) {
        nextSelected.add(key);
      }
    }

    setSelectedKeys(nextSelected);
    onSyncSelection();
  };

  const detachWindowListeners = () => {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
  };

  function onPointerUp() {
    if (!dragging) return;
    dragging = false;
    marqueeEl.style.display = 'none';
    detachWindowListeners();

    if (!moved) {
      onClearSelection();
    }
  }

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target !== gridEl) return;
    dragging = true;
    moved = false;
    startClientX = e.clientX;
    startClientY = e.clientY;
    baseSelection = e.ctrlKey || e.metaKey ? new Set(getSelectedKeys()) : new Set();

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  gridEl.addEventListener('pointerdown', onPointerDown);

  return () => {
    dragging = false;
    detachWindowListeners();
    gridEl.removeEventListener('pointerdown', onPointerDown);
  };
}
