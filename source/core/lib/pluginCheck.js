const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Checks the exports of a loaded plugin file against the contract: only metaKeys and hooks, hooks are functions.
// Returns { fail } (the plugin cannot run) or { warns } (a list of messages, possibly empty).
export function pluginCheck(module, entry, { metaKeys, hooks }) {
  if (module === null || typeof module !== 'object') return { fail: 'the file exports nothing' };

  const hookNames = Object.values(hooks);
  const allowed   = new Set([...metaKeys, ...hookNames]);
  const warns     = [];

  for (const key of Object.keys(module)) {
    if (!allowed.has(key)) warns.push(`unknown export "${key}" (allowed: ${[...allowed].join(', ')})`);
  }
  for (const name of hookNames) {
    if (module[name] !== undefined && typeof module[name] !== 'function') return { fail: `export "${name}" must be a function` };
  }
  // the scanner resolved these from the file text: a difference means the file declares them in a way the scanner cannot read
  for (const key of metaKeys) {
    if (module[key] !== undefined && !same(module[key], entry[key])) warns.push(`export "${key}" is ${JSON.stringify(module[key])} but the manifest has ${JSON.stringify(entry[key])}; write it as a literal`);
  }
  return { warns };
}
