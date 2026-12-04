import fs                from 'node:fs';
import { exportRead }    from '../../vite/lib/exportRead.js';
import { kindRead }      from './kindRead.js';

// Warnings about wiring that works but does nothing. Returns [{ level: 'warn', file, rule, message }]; `rel` turns a path into the printed one.
export function structureCheck({ tree, structure, rel }) {
  const { modes, anyMode, kindCalls, kindSettings, idSeparator } = structure;
  const known  = new Set(modes);
  const out    = [];
  const warn   = (file, rule, message) => out.push({ level: 'warn', file, rule, message });

  const hostById    = new Map(tree.hosts.map((host) => [host.id, host]));
  const hostModes   = (host) => (Array.isArray(host.meta.appModes) ? host.meta.appModes : null);   // null = every mode
  const hostFile    = (host) => `${rel(host.dir)}/module.json`;
  const settingsOf  = (id) => tree.settings.find((item) => settingKey(item, idSeparator) === id)?.values;

  // 1. appModes
  for (const host of tree.hosts) {
    for (const mode of hostModes(host) ?? []) {
      if (mode !== anyMode && !known.has(mode)) warn(hostFile(host), 'unknown-mode', `host "${host.id}" lists the app mode "${mode}", which no transition knows (typo?)`);
    }
  }

  for (const plugin of tree.plugins) {
    const host = hostById.get(plugin.host);
    const read = exportRead(fs.readFileSync(plugin.path, 'utf8'), 'appModes');
    if (!read.found || read.error || !Array.isArray(read.value)) continue;   // the scanner already warns about these

    const allowed = hostModes(host);
    for (const mode of read.value) {
      if (mode !== anyMode && !known.has(mode)) warn(rel(plugin.path), 'unknown-mode', `plugin "${plugin.id}" lists the app mode "${mode}", which no transition knows (typo?)`);
    }
    if (!allowed || read.value.length === 0) continue;

    const never = read.value.filter((mode) => mode !== anyMode && !allowed.includes(mode));
    if (never.length === read.value.length) warn(rel(plugin.path), 'plugin-never-runs', `plugin "${plugin.id}" never runs: its appModes (${read.value.join(', ')}) are all outside the appModes of host "${host.id}" (${allowed.join(', ')})`);
    else if (never.length) warn(rel(plugin.path), 'plugin-mode-unused', `plugin "${plugin.id}" lists ${never.map((m) => `"${m}"`).join(', ')}, but host "${host.id}" is never active there (host appModes: ${allowed.join(', ')})`);
  }

  // 2. plugin kind folders no host reads
  const kinds = new Map(tree.hosts.map((host) => [host.id, kindRead({ sources: host.sources, settings: settingsOf(host.id), kindCalls, kindSettings })]));
  const warned = new Set();
  for (const plugin of tree.plugins) {
    const key = `${plugin.host}/${plugin.kind}`;
    if (kinds.get(plugin.host).has(plugin.kind) || warned.has(key)) continue;

    warned.add(key);
    const read = [...kinds.get(plugin.host)];
    warn(rel(plugin.path), 'kind-unread', `host "${plugin.host}" never reads the plugin folder "${plugin.kind}" (it reads: ${read.join(', ') || 'none'}); a misspelled folder name?`);
  }

  // 3. settings files without a module
  for (const item of tree.settings) {
    const file = rel(item.path);
    const [host, kind, ...deeper] = item.dirs;

    if (!host || deeper.length) continue;   // sourceConfigScan reports the wrong depth
    if (!hostById.has(host)) { warn(file, 'settings-no-module', `settings file for the host "${host}", which does not exist`); continue; }
    if (!kind) {
      if (item.base !== host) warn(file, 'settings-no-module', `the settings of host "${host}" must be named ${host}${structureSuffix(structure)}`);
      continue;
    }
    const id = `${host}${idSeparator}${item.base}`;
    if (!tree.plugins.some((plugin) => plugin.id === id)) warn(file, 'settings-no-module', `settings file for the plugin "${id}", which does not exist`);
  }

  return out;
}

const structureSuffix = (structure) => structure.settingsSuffix;

// id of the module a settings file belongs to: <host> or <host><sep><file>
function settingKey(item, separator) {
  if (item.dirs.length === 1 && item.base === item.dirs[0]) return item.dirs[0];
  return item.dirs.length === 2 ? `${item.dirs[0]}${separator}${item.base}` : null;
}
