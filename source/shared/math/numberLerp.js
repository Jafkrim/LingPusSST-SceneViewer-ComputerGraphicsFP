// Linear interpolation, inverse lerp, easing, and decimal rounding helpers.
export const lerp = (from, to, t) => from + (to - from) * t;

export const inverseLerp = (from, to, value) => (to === from ? 0 : (value - from) / (to - from));

export function easeOutCubic(t) {
  const inv = 1 - Math.min(1, Math.max(0, t));
  return 1 - inv * inv * inv;
}

export function roundToPrecision(value, precision = 0) {
  const factor = 10 ** precision;
  const rounded = Math.round((Number(value) + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}
