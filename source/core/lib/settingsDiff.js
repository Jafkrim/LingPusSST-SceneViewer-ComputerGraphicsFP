// keys of values whose content differs from the defaults (top level, compared as JSON)
export function settingsDiff(defaults, values) {
  const out = {};

  for (const key of Object.keys(defaults)) {
    if (JSON.stringify(values[key]) !== JSON.stringify(defaults[key])) out[key] = values[key];
  }
  return out;
}
