const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isList  = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');

// Checks the entries of virtual:module-manifest ({ modules, plugins }) and fills in defaults. Bad values warn and fall back.
// A plugin needs a known host; without its own appModes it follows the host. An empty appModes list drops the plugin.
export function manifestRead(manifest, { identityKeys, defaults, plugin, phases, anyMode, warn }) {
  const modules = moduleRead(manifest?.modules, { identityKeys, defaults, phases, anyMode, warn });
  return { modules, plugins: pluginRead(manifest?.plugins, modules, { ...plugin, warn }) };
}

function pluginRead(raws, modules, { identityKeys, defaults, warn }) {
  const hosts = new Map(modules.map((entry) => [entry.id, entry]));
  const known = new Set([...identityKeys, ...Object.keys(defaults)]);
  const seen  = new Set();
  const out   = [];

  for (const raw of raws ?? []) {
    const id = raw?.id;
    if (typeof id !== 'string' || !id) { warn('a plugin without an id was ignored'); continue; }
    if (seen.has(id) || hosts.has(id)) { warn(`plugin "${id}" has the same id as another module or plugin, ignored`); continue; }
    seen.add(id);

    const host = hosts.get(raw.host);
    if (!host) { warn(`plugin "${id}" has unknown host "${raw.host}", ignored`); continue; }
    if (typeof raw.kind !== 'string' || typeof raw.file !== 'string') { warn(`plugin "${id}" has no kind or file, ignored`); continue; }

    for (const key of Object.keys(raw)) {
      if (!known.has(key)) warn(`plugin "${id}": unknown key "${key}"`);
    }

    const entry = { ...structuredClone(defaults), load: null };
    for (const key of known) {
      if (key in raw) entry[key] = raw[key];
    }

    if (entry.appModes !== null && !isList(entry.appModes)) {
      warn(`plugin "${id}": invalid "appModes", using the host's`);
      entry.appModes = null;
    }
    if (isList(entry.appModes) && entry.appModes.length === 0) { warn(`plugin "${id}" has an empty appModes, ignored`); continue; }
    if (entry.appModes === null) entry.appModes = [...host.appModes];

    if (!Number.isFinite(entry.index)) {
      warn(`plugin "${id}": invalid "index", using the default`);
      entry.index = defaults.index;
    }
    out.push(entry);
  }
  return out;
}

function moduleRead(modules, { identityKeys, defaults, phases, anyMode, warn }) {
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

    out.push(entry);
  }
  return out;
}
