import * as THREE from 'three';
import defaultTheme from '@/ui/themes/themePresets/builtInDark.json';

const HEX_RE = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGBA_RE = /^rgba?\(([^)]+)\)$/i;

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

/**
 * Splits a CSS color string into an opaque color string and an alpha (0..1).
 * Accepts `#RGB`, `#RGBA`, `#RRGGBB`, `#RRGGBBAA` and legacy `rgb()` / `rgba()`; anything else is passed
 * through untouched with alpha 1. THREE.Color has no alpha channel, so alpha is always split off here.
 */
export function parseColorAlpha(value) {
  const raw = String(value ?? '').trim();

  const hex = HEX_RE.exec(raw);
  if (hex) {
    let digits = hex[1];
    if (digits.length <= 4) digits = [...digits].map((c) => c + c).join('');
    return {
      css: `#${digits.slice(0, 6)}`,
      alpha: digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : 1,
    };
  }

  const fn = RGBA_RE.exec(raw);
  if (fn) {
    const parts = fn[1].split(/[\s,/]+/).filter(Boolean);
    const alpha = parts.length >= 4 ? parseFloat(parts[3]) : 1;
    return {
      css: `rgb(${parts.slice(0, 3).join(',')})`,
      alpha: Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1,
    };
  }

  return { css: raw, alpha: 1 };
}

/** RGB of a theme color token (alpha, if any, is ignored). */
export function readThemeColor(token, root = typeof document !== 'undefined' ? document.documentElement : null) {
  return new THREE.Color().setStyle(parseColorAlpha(readThemeToken(token, root)).css);
}

/** RGB and alpha of a theme color token, e.g. `#ff0000cc` -> `{ color, alpha: 0.8 }`. */
export function readThemeColorAlpha(token, root = typeof document !== 'undefined' ? document.documentElement : null) {
  const { css, alpha } = parseColorAlpha(readThemeToken(token, root));
  return { color: new THREE.Color().setStyle(css), alpha };
}

export function readThemeNumber(token, root = typeof document !== 'undefined' ? document.documentElement : null) {
  const value = parseFloat(readThemeToken(token, root));
  return Number.isFinite(value) ? value : null;
}
