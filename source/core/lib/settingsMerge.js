const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function settingsMerge(base, ...layers) {
  const out = { ...base };

  for (const layer of layers) {
    for (const [key, value] of Object.entries(layer ?? {})) {
      out[key] = isPlain(out[key]) && isPlain(value) ? settingsMerge(out[key], value) : value;
    }
  }
  return out;
}
