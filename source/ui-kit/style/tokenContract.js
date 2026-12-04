// The token contract between ui-kit and the theme module. Widgets use only var(--lp-<token>) (see token.css for the names and defaults).
// A theme preset sets the same names at runtime. Provisional until the full widget set exists.
export const tokenPrefix = 'lp';

// colorBackground -> --lp-color-background
export const tokenName = (key) => `--${tokenPrefix}-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
