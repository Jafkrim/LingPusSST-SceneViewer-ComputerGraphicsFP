import * as THREE from 'three';
import defaultTheme from '@/ui/themes/themePresets/builtInDark.json';

/**
 * Reads theme tokens applied to the document root by `ThemeManager`.
 * Falls back to `builtInDark.json` so no color/token literal lives in JS modules.
 */
export function readThemeToken(token, root = typeof document !== 'undefined' ? document.documentElement : null) {
  if (root && typeof getComputedStyle === 'function') {
    const live = getComputedStyle(root).getPropertyValue(token).trim();
    if (live) return live;
  }
  return String(defaultTheme.tokens[token] ?? '');
}

export function readThemeColor(token, root = typeof document !== 'undefined' ? document.documentElement : null) {
  return new THREE.Color().setStyle(readThemeToken(token, root));
}

export function readThemeNumber(token, root = typeof document !== 'undefined' ? document.documentElement : null) {
  const value = parseFloat(readThemeToken(token, root));
  return Number.isFinite(value) ? value : null;
}
