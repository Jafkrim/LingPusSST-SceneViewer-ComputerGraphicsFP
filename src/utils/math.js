/** Pure math helpers shared across systems. No DOM, no Three.js. */

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(from, to, t) {
  return from + (to - from) * t;
}

export function inverseLerp(from, to, value) {
  return from === to ? 0 : (value - from) / (to - from);
}

/** Cubic ease-out, `t` in [0, 1]. */
export function easeOutCubic(t) {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

/** Rounds to `precision` decimals, compensating float error and never returning `-0`. */
export function roundToPrecision(value, precision = 0) {
  const factor = 10 ** precision;
  const rounded = Math.round((Number(value) + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Wraps `value` into [0, period). */
export function wrap(value, period) {
  return ((value % period) + period) % period;
}

/** Normalizes an angle in degrees into (-180, 180]. */
export function normalizeAngleDeg(deg) {
  let angle = deg % 360;
  if (angle > 180) angle -= 360;
  if (angle <= -180) angle += 360;
  return angle;
}

/** Shortest angular distance in degrees between two angles. */
export function angularDistanceDeg(a, b) {
  return Math.abs(normalizeAngleDeg(a - b));
}
