import hudSettings from '@/config/hudSettings.json';
import { clamp } from '@/utils/math.js';

/** Shared DOM, zoom, and UI-scale helpers used across HUD panels. */

export function isEditableElement(target) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function getBrowserZoom(bounds = hudSettings.browserZoom) {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return clamp(dpr, bounds.min, bounds.max);
}

export function getUiScale(config = {}) {
  if (typeof document !== 'undefined' && typeof getComputedStyle === 'function') {
    const cssScale = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')
    );
    if (Number.isFinite(cssScale) && cssScale > 0) return cssScale;
  }
  return (Number(config?.uiScale?.value ?? 100) || 100) / 100;
}

export function getHudRect(el, zoomBounds = hudSettings.browserZoom) {
  const rect = el.getBoundingClientRect();
  const bz = getBrowserZoom(zoomBounds);
  return {
    left: rect.left * bz,
    top: rect.top * bz,
    right: rect.right * bz,
    bottom: rect.bottom * bz,
    width: rect.width * bz,
    height: rect.height * bz,
  };
}

export function preventNonInputTextSelection(containerEl, allowPredicate, { clearOnMouseUp = false } = {}) {
  const isAllowed = (target) =>
    typeof allowPredicate === 'function' ? allowPredicate(target) : target instanceof HTMLInputElement;

  containerEl.addEventListener('selectstart', (e) => {
    if (!isAllowed(e.target)) e.preventDefault();
  });

  containerEl.addEventListener('mousedown', (e) => {
    if (!isAllowed(e.target)) {
      if (document.activeElement instanceof HTMLElement && document.activeElement !== e.target) {
        document.activeElement.blur();
      }
      e.preventDefault();
    }
  });

  if (clearOnMouseUp) {
    containerEl.addEventListener('mouseup', (e) => {
      if (!isAllowed(e.target)) {
        window.getSelection()?.removeAllRanges?.();
      }
    });
  }

  containerEl.addEventListener('dblclick', (e) => {
    if (!isAllowed(e.target)) {
      e.preventDefault();
      window.getSelection()?.removeAllRanges?.();
    }
  });
}
