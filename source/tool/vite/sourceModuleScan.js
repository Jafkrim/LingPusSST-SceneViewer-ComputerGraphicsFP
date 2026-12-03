import { directoryScan }       from './lib/directoryScan.js';
import { fileWatch }           from './lib/fileWatch.js';
import { pathContain }         from './lib/pathContain.js';
import { pathNormalize }       from './lib/pathNormalize.js';
import { virtualModuleCreate } from './lib/virtualModuleCreate.js';
import fs                      from 'node:fs';
import path                    from 'node:path';
import settingsResolve         from './settingsResolve.js';

// source/module/<id>/module.json (+ module.js)
const levels = ['module'];

function scanModules({ moduleRoot, moduleFile, entryFile, tag, warn }) {
  const records = directoryScan(moduleRoot, {
    levels,
    accept: (r) => r.dirs.length === 1 && !r.module.startsWith('.') && (r.name === moduleFile || r.name === entryFile),
  });

  const found = new Map();
  for (const r of records) {
    if (!found.has(r.module)) found.set(r.module, { id: r.module, meta: null, entry: null, hasMeta: false });
    const item = found.get(r.module);

    if (r.name === entryFile) {
      item.entry = pathNormalize(r.file);
      continue;
    }

    item.hasMeta = true;
    try {
      item.meta = JSON.parse(fs.readFileSync(r.file, 'utf8'));
    } catch (err) {
      warn(`${tag} ${r.module}/${moduleFile} is not valid JSON: ${err.message}`);
    }
  }

  const modules = [];
  for (const item of found.values()) {
    if (!item.hasMeta) { warn(`${tag} ${item.id} has ${entryFile} but no ${moduleFile}, ignored`); continue; }
    if (item.meta === null || typeof item.meta !== 'object' || Array.isArray(item.meta)) {
      if (item.meta !== null) warn(`${tag} ${item.id}/${moduleFile} must be a JSON object, ignored`);
      continue;
    }
    if (item.meta.id !== undefined && item.meta.id !== item.id) warn(`${tag} ${item.id}/${moduleFile}: id "${item.meta.id}" does not match folder name, folder name is used`);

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
  const { pluginName, root, moduleDir, moduleFile, entryFile, virtualId, reloadDelay } = settingsResolve('sourceModuleScan', options);

  const moduleRoot = path.resolve(root, moduleDir);

  let viteConfig;
  let index = null;

  const getModules = () =>
    (index ??= scanModules({
      moduleRoot,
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
