const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isList  = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');

// Checks the entries of virtual:module-manifest and fills in defaults. Bad values warn and fall back.
export function manifestRead(modules, { identityKeys, defaults, phases, anyMode, warn }) {
  if (!phases.includes(defaults.phase)) throw new Error(`[manifest] default phase "${defaults.phase}" is not one of: ${phases.join(', ')}`);

  const known = new Set([...identityKeys, ...Object.keys(defaults)]);
  const seen  = new Set();
  const out   = [];

  for (const raw of modules ?? []) {
    const id = raw?.id;
    if (typeof id !== 'string' || !id) { warn('a module without an id was ignored'); continue; }
    if (seen.has(id))                  { warn(`module "${id}" is declared twice, the second one is ignored`); continue; }
    seen.add(id);

    for (const key of Object.keys(raw)) {
      if (!known.has(key)) warn(`module "${id}": unknown key "${key}" in module.json`);
    }

    const entry = { name: id, load: null, ...structuredClone(defaults) };
    for (const key of known) {
      if (key in raw) entry[key] = raw[key];
    }

    const fallback = (key, ok, value) => {
      if (ok) return;
      warn(`module "${id}": invalid "${key}", using the default`);
      entry[key] = value;
    };

    if (entry.appModes === null) entry.appModes = [anyMode];
    fallback('appModes',    isList(entry.appModes) && entry.appModes.length > 0, [anyMode]);
    fallback('phase',       phases.includes(entry.phase),                         defaults.phase);
    fallback('index',       Number.isFinite(entry.index),                         defaults.index);
    fallback('requires',    isList(entry.requires),                               []);
    fallback('parts',       isPlain(entry.parts),                                 {});
    fallback('contributes', isPlain(entry.contributes),                           {});
    fallback('settings',    isPlain(entry.settings),                              {});

    out.push(entry);
  }
  return out;
}
