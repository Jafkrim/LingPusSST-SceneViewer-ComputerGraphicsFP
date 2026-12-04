const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Checks the `ui` of virtual:config-manifest: settings id -> setting -> { type, ... }. Bad entries warn and are dropped.
// Whether a type is known is not decided here (core has no widgets): the screen that shows the settings warns about that.
// Returns a Map: settings id -> { setting: entry }.
export function uiCheck(ui, { settings, moduleIds, warn }) {
  const out = new Map();

  for (const [id, entries] of Object.entries(isPlain(ui) ? ui : {})) {
    if (!moduleIds.has(id)) { warn(`ui description for \"${id}\", which has no module or plugin of that name, ignored`); continue; }

    const defaults = settings(id);
    const clean    = {};
    for (const [key, entry] of Object.entries(entries)) {
      if (!(key in defaults))                                { warn(`ui description of \"${id}\": \"${key}\" is not a setting of it, ignored`); continue; }
      if (!isPlain(entry) || typeof entry.type !== 'string' || !entry.type) { warn(`ui description of \"${id}\": \"${key}\" needs a type (a string), ignored`); continue; }
      clean[key] = entry;
    }
    if (Object.keys(clean).length) out.set(id, clean);
  }
  return out;
}
