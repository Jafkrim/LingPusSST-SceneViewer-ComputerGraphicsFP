// Reads active --lp-* theme tokens from the computed document style so WebGL, shaders, and canvas drawers never hardcode colors.
import { tokenName } from './tokenContract.js';

export function readToken(tokenOrKey, fallback = '') {
  const name = String(tokenOrKey).startsWith('--') ? tokenOrKey : tokenName(tokenOrKey);
  if (typeof globalThis.document === 'undefined' || !globalThis.getComputedStyle) return fallback;
  const val = globalThis.getComputedStyle(globalThis.document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

export function readTokenNumber(tokenOrKey, fallback = null) {
  const raw = readToken(tokenOrKey, '');
  if (!raw) return fallback;
  const num = Number.parseFloat(raw);
  return Number.isFinite(num) ? num : fallback;
}

// Parses #RRGGBB or #RRGGBBAA (or #RGB) or css string into { hex, alpha, css }.
export function parseColorAlpha(raw, fallbackHex = '#ffffff', fallbackAlpha = 1) {
  const str = String(raw || '').trim();
  if (!str) return { hex: fallbackHex, alpha: fallbackAlpha, css: fallbackHex };

  if (str.startsWith('#')) {
    const body = str.slice(1);
    if (body.length === 8) {
      const hex = `#${body.slice(0, 6)}`;
      const alpha = Number.parseInt(body.slice(6, 8), 16) / 255;
      return { hex, alpha: Number.isFinite(alpha) ? alpha : fallbackAlpha, css: hex };
    }
    if (body.length === 6 || body.length === 3) {
      return { hex: str, alpha: fallbackAlpha, css: str };
    }
  }
  return { hex: str, alpha: fallbackAlpha, css: str };
}

export function readTokenColor(tokenOrKey, fallbackHex = '#ffffff') {
  return parseColorAlpha(readToken(tokenOrKey, fallbackHex), fallbackHex, 1).hex;
}

export function readTokenColorAlpha(tokenOrKey, fallbackHex = '#ffffff', fallbackAlpha = 1) {
  return parseColorAlpha(readToken(tokenOrKey, ''), fallbackHex, fallbackAlpha);
}
