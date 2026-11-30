/** Plain-object helpers shared by config handling. */

export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Recursively merges `override` into a copy of `base`.
 * Arrays and primitives in `override` replace the base value; plain objects merge.
 */
export function deepMerge(base, override) {
  if (!isPlainObject(override)) {
    return override !== undefined ? override : base;
  }
  const out = { ...(isPlainObject(base) ? base : {}) };
  for (const [key, value] of Object.entries(override)) {
    out[key] = isPlainObject(value) && isPlainObject(out[key]) ? deepMerge(out[key], value) : value;
  }
  return out;
}
