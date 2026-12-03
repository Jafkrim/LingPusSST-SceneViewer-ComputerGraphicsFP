import { directoryScan }       from './lib/directoryScan.js';
import { fileWatch }           from './lib/fileWatch.js';
import { hiddenCheck }         from './lib/hiddenCheck.js';
import { pathContain }         from './lib/pathContain.js';
import { pathNormalize }       from './lib/pathNormalize.js';
import { virtualModuleCreate } from './lib/virtualModuleCreate.js';
import fs                      from 'node:fs';
import path                    from 'node:path';
import settingsResolve         from './settingsResolve.js';

// source/module/<group>/<id>/module.json (+ module.js). levels names the folder depth, the last level is the module id.
function scanModules({ moduleRoot, levels, hiddenPrefix, moduleFile, entryFile, tag, warn }) {
  const idLevel = levels.at(-1);

  const records = directoryScan(moduleRoot, {
    levels,
    accept: (r) => !r.dirs.some((d) => hiddenCheck(d, hiddenPrefix)) && (r.name === moduleFile || (r.name === entryFile && r.dirs.length === levels.length)),
  });

  const found = new Map();
  for (const r of records) {
    const where = r.dirs.join('/') || '(module root)';
    if (r.dirs.length !== levels.length) {
      warn(`${tag} ${where}/${moduleFile} is at the wrong depth, a module folder is ${levels.map((l) => `<${l}>`).join('/')}/, ignored`);
      continue;
    }
    if (!found.has(where)) found.set(where, { id: r[idLevel], where, meta: null, entry: null, hasMeta: false });
    const item = found.get(where);

    if (r.name === entryFile) {
      item.entry = pathNormalize(r.file);
      continue;
    }

    item.hasMeta = true;
    try {
      item.meta = JSON.parse(fs.readFileSync(r.file, 'utf8'));
    } catch (err) {
      warn(`${tag} ${where}/${moduleFile} is not valid JSON: ${err.message}`);
    }
  }

  const modules = [];
  const taken   = new Map();
  for (const item of found.values()) {
    if (!item.hasMeta) { warn(`${tag} ${item.where} has ${entryFile} but no ${moduleFile}, ignored`); continue; }
    if (item.meta === null || typeof item.meta !== 'object' || Array.isArray(item.meta)) {
      if (item.meta !== null) warn(`${tag} ${item.where}/${moduleFile} must be a JSON object, ignored`);
      continue;
    }
    if (taken.has(item.id)) { warn(`${tag} module id "${item.id}" is in both ${taken.get(item.id)} and ${item.where}, the second is ignored`); continue; }
    if (item.meta.id !== undefined && item.meta.id !== item.id) warn(`${tag} ${item.where}/${moduleFile}: id "${item.meta.id}" does not match folder name, folder name is used`);

    taken.set(item.id, item.where);
    modules.push({ id: item.id, meta: item.meta, entry: item.entry });
  }
  return modules;
}

// module code is loaded on demand: each entry gets a load() with a dynamic import, so Vite makes one chunk per module
function sourceCreate(modules) {
  const items = modules.map(({ id, meta, entry }) => {
    const load = entry ? `() => import(${JSON.stringify(entry)})` : 'null';
    return `  { ...${JSON.stringify(meta)}, id: ${JSON.stringify(id)}, load: ${load} }`;
  });
  return `export default { modules: [\n${items.join(',\n')}\n] };`;
}

export default function sourceModuleScan(options = {}) {
  const { pluginName, root, moduleDir, levels, hiddenPrefix, moduleFile, entryFile, virtualId, reloadDelay } = settingsResolve('sourceModuleScan', options);

  const moduleRoot = path.resolve(root, moduleDir);

  let viteConfig;
  let index = null;

  const getModules = () =>
    (index ??= scanModules({
      moduleRoot,
      levels,
      hiddenPrefix,
      moduleFile,
      entryFile,
      tag  : `[${pluginName}]`,
      warn : (msg) => viteConfig.logger.warn(msg),
    }));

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
      fileWatch(server, {
        paths        : [moduleRoot],
        delay        : reloadDelay,
        virtualIds   : [virtual.resolvedId],
        onInvalidate : () => { index = null; },
        shouldReload : (file, event) => {
          if (!pathContain(moduleRoot, file)) return false;
          const name = path.basename(file);
          return name === moduleFile || (name === entryFile && event !== 'change');
        },
      });
    },
  };
}
