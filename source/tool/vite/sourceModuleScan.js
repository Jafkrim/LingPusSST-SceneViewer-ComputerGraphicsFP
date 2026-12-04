import { directoryScan }       from './lib/directoryScan.js';
import { exportRead }          from './lib/exportRead.js';
import { fileWatch }           from './lib/fileWatch.js';
import { hiddenCheck }         from './lib/hiddenCheck.js';
import { pathContain }         from './lib/pathContain.js';
import { pathNormalize }       from './lib/pathNormalize.js';
import { tableFormat }         from './lib/tableFormat.js';
import { virtualModuleCreate } from './lib/virtualModuleCreate.js';
import fs                      from 'node:fs';
import path                    from 'node:path';
import settingsResolve         from './settingsResolve.js';

const extensionMatch = (name, exts) => exts.some((ext) => name.endsWith(`.${ext}`));
const isModeList     = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x);

// source/module/<levels...>/ is a host when it holds module.json. Its other subfolders (except lib/) are plugin folders,
// and every file in a plugin folder is a plugin: <levels...>/<pluginLevels...>/<file>.js
function scanModules({ moduleRoot, levels, pluginLevels, libFolders, pluginExt, idSeparator, hiddenPrefix, moduleFile, entryFile, tag, warn }) {
  const hostDepth   = levels.length;
  const pluginDepth = hostDepth + pluginLevels.length;
  const idLevel     = levels.at(-1);
  const kindLevel   = pluginLevels.at(-1);
  const extension   = pluginExt.map((ext) => `.${ext}`);

  const scanned = directoryScan(moduleRoot, {
    levels   : [...levels, ...pluginLevels],
    accept   : (r) => !r.dirs.some((d) => hiddenCheck(d, hiddenPrefix)) && !hiddenCheck(r.name, hiddenPrefix),
  });

  const hosts   = new Map();
  const plugins = [];

  for (const r of scanned) {
    const depth = r.dirs.length;
    const where = r.dirs.slice(0, hostDepth).join('/');
    const label = `${r.dirs.join('/')}/${r.name}`.replace(/^\//, '');

    if (depth === hostDepth && (r.name === moduleFile || r.name === entryFile)) {
      if (!hosts.has(where)) hosts.set(where, { id: r[idLevel], where, meta: null, entry: null, hasMeta: false });
      const host = hosts.get(where);

      if (r.name === entryFile) { host.entry = pathNormalize(r.file); continue; }

      host.hasMeta = true;
      try {
        host.meta = JSON.parse(fs.readFileSync(r.file, 'utf8'));
      } catch (err) {
        warn(`${tag} ${label} is not valid JSON: ${err.message}`);
      }
      continue;
    }

    if (r.name === moduleFile) {
      warn(`${tag} ${label} is at the wrong depth, a host is ${levels.map((l) => `<${l}>`).join('/')}/${moduleFile}, ignored`);
      continue;
    }

    // inside a plugin folder: <host>/<kind>/<file>
    if (depth < hostDepth + 1 || libFolders.includes(r.dirs[hostDepth])) continue;

    if (depth > pluginDepth) {
      warn(`${tag} ${label} is nested too deep, plugin files sit directly in ${levels.map((l) => `<${l}>`).join('/')}/<${kindLevel}>/ (put helpers in ${libFolders[0]}/), ignored`);
      continue;
    }
    if (depth < pluginDepth) continue;

    const ext = extension.find((e) => r.name.endsWith(e));
    if (!ext) {
      warn(`${tag} ${label} is not a plugin file (${extension.join(', ')}), ignored`);
      continue;
    }

    const file = r.name.slice(0, -ext.length);
    if (!file || file.includes(idSeparator)) {
      warn(`${tag} ${label}: a plugin file name cannot contain "${idSeparator}" (the plugin id is <host>${idSeparator}<file>), ignored`);
      continue;
    }
    plugins.push({ where, host: r[idLevel], kind: r[kindLevel], file, source: r.file, label });
  }

  // hosts: valid module.json, one id each
  const modules = [];
  const taken   = new Map();
  const usable  = new Map();
  for (const host of hosts.values()) {
    if (!host.hasMeta) { warn(`${tag} ${host.where} has ${entryFile} but no ${moduleFile}, ignored`); continue; }
    if (host.meta === null || typeof host.meta !== 'object' || Array.isArray(host.meta)) {
      if (host.meta !== null) warn(`${tag} ${host.where}/${moduleFile} must be a JSON object, ignored`);
      continue;
    }
    if (host.id.includes(idSeparator)) { warn(`${tag} ${host.where}: a host folder name cannot contain "${idSeparator}", ignored`); continue; }
    if (taken.has(host.id)) { warn(`${tag} module id "${host.id}" is in both ${taken.get(host.id)} and ${host.where}, the second is ignored`); continue; }
    if (host.meta.id !== undefined && host.meta.id !== host.id) warn(`${tag} ${host.where}/${moduleFile}: id "${host.meta.id}" does not match folder name, folder name is used`);

    taken.set(host.id, host.where);
    usable.set(host.where, host);
    modules.push({ id: host.id, meta: host.meta, entry: host.entry });
  }

  // plugins: the host must exist; appModes and index are read from the file text (they must be literals)
  const found   = [];
  const unhosted = new Set();
  const ids     = new Map();
  for (const plugin of plugins) {
    const host = usable.get(plugin.where);
    if (!host) {
      if (!unhosted.has(plugin.where)) warn(`${tag} ${plugin.where} has plugin files but no usable ${moduleFile}, its plugins are ignored`);
      unhosted.add(plugin.where);
      continue;
    }

    const id = `${host.id}${idSeparator}${plugin.file}`;
    if (ids.has(id)) { warn(`${tag} plugin id "${id}" is in both ${ids.get(id)} and ${plugin.label}, the second is ignored`); continue; }
    ids.set(id, plugin.label);

    const source = fs.readFileSync(plugin.source, 'utf8');
    const item   = { id, host: host.id, kind: plugin.kind, file: plugin.file, entry: pathNormalize(plugin.source), label: plugin.label };

    const modes = exportRead(source, 'appModes');
    if (modes.found && modes.error)             warn(`${tag} ${plugin.label}: appModes cannot be read (${modes.error}), the host's appModes are used`);
    else if (modes.found && !isModeList(modes.value)) warn(`${tag} ${plugin.label}: appModes must be a list of mode names, the host's appModes are used`);
    else if (modes.found && modes.value.length === 0) { warn(`${tag} ${plugin.label}: appModes is empty, the plugin never runs`); item.appModes = []; }
    else if (modes.found)                       item.appModes = modes.value;

    const index = exportRead(source, 'index');
    if (index.found && index.error)             warn(`${tag} ${plugin.label}: index cannot be read (${index.error}), 0 is used`);
    else if (index.found && !Number.isFinite(index.value)) warn(`${tag} ${plugin.label}: index must be a number, 0 is used`);
    else if (index.found)                       item.index = index.value;

    found.push(item);
  }

  return { modules, plugins: found };
}

// every module and plugin gets its own lazy load(): Vite makes one chunk per file
function sourceCreate({ modules, plugins }) {
  const loader = (entry) => (entry ? `() => import(${JSON.stringify(entry)})` : 'null');

  const hostItems = modules.map(({ id, meta, entry }) =>
    `  { ...${JSON.stringify(meta)}, id: ${JSON.stringify(id)}, load: ${loader(entry)} }`);

  const pluginItems = plugins.map(({ id, host, kind, file, appModes, index, entry }) => {
    const data = { id, host, kind, file, ...(appModes !== undefined && { appModes }), ...(index !== undefined && { index }) };
    return `  { ...${JSON.stringify(data)}, load: ${loader(entry)} }`;
  });

  return `export default {\n  modules: [\n${hostItems.join(',\n')}\n  ],\n  plugins: [\n${pluginItems.join(',\n')}\n  ],\n};`;
}

// id | host | appModes of every host and plugin. A plugin without its own appModes shows its host's.
function startTable({ modules, plugins }, { columns, empty, any, separator }) {
  const show   = (modes) => (modes === undefined || modes === null ? any : modes.length ? modes.join(',') : empty);
  const hostOf = new Map(modules.map((m) => [m.id, m.meta.appModes]));

  const rows = [
    ...modules.map((m) => ({ id: m.id, host: empty, appModes: show(m.meta.appModes) })),
    ...plugins.map((p) => ({ id: p.id, host: p.host, appModes: show(p.appModes ?? hostOf.get(p.host)) })),
  ];
  return tableFormat(columns, rows, { separator });
}

export default function sourceModuleScan(options = {}) {
  const settings = settingsResolve('sourceModuleScan', options);
  const { pluginName, root, moduleDir, levels, pluginLevels, libFolders, pluginExt, idSeparator, hiddenPrefix, moduleFile, entryFile, virtualId, reloadDelay, table } = settings;

  const moduleRoot = path.resolve(root, moduleDir);

  let viteConfig;
  let index   = null;

  // report: print the start table (only when the server starts or the file set changes, not on every code edit)
  const getModules = (report = false) => {
    if (index) return index;

    index = scanModules({
      moduleRoot,
      levels,
      pluginLevels,
      libFolders,
      pluginExt,
      idSeparator,
      hiddenPrefix,
      moduleFile,
      entryFile,
      tag  : `[${pluginName}]`,
      warn : (msg) => viteConfig.logger.warn(msg),
    });
    if (report && table.enabled) viteConfig.logger.info(`[${pluginName}] modules and plugins\n${startTable(index, table)}`);
    return index;
  };

  const virtual = virtualModuleCreate(virtualId, () => sourceCreate(getModules()));

  return {
    name: pluginName,

    configResolved(config) {
      viteConfig = config;
    },

    resolveId: virtual.resolveId,
    load     : virtual.load,

    buildStart() {
      index = null;
    },

    configureServer(server) {
      // scan once the server is up, so warnings and the table show at start and not at the first page load
      server.httpServer?.once('listening', () => getModules(true));

      fileWatch(server, {
        paths        : [moduleRoot],
        delay        : reloadDelay,
        virtualIds   : [virtual.resolvedId],
        onInvalidate : () => { index = null; getModules(true); },

        // a plugin file holds its own appModes and index, so editing any file in the tree makes the scan stale
        onEvent      : (file) => { if (pathContain(moduleRoot, file)) index = null; },
        shouldReload : (file, event) => {
          if (!pathContain(moduleRoot, file)) return false;
          const name = path.basename(file);
          if (hiddenCheck(name, hiddenPrefix)) return false;
          if (name === moduleFile) return true;
          return event !== 'change' && (name === entryFile || extensionMatch(name, pluginExt));
        },
      });
    },
  };
}
