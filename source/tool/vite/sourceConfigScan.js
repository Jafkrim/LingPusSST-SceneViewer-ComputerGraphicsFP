import { directoryScan }       from './lib/directoryScan.js';
import { fileWatch }           from './lib/fileWatch.js';
import { hiddenCheck }         from './lib/hiddenCheck.js';
import { pathContain }         from './lib/pathContain.js';
import { pathNormalize }       from './lib/pathNormalize.js';
import { virtualModuleCreate } from './lib/virtualModuleCreate.js';
import path                    from 'node:path';
import settingsResolve         from './settingsResolve.js';

// source/config/module/<id><suffix>, for example bloomSettings.js -> module "bloom"
function scanConfigs({ configRoot, suffix, hiddenPrefix, tag, warn }) {
  const records = directoryScan(configRoot, {
    accept: (r) => r.dirs.length === 0 && !hiddenCheck(r.name, hiddenPrefix) && r.name.endsWith(suffix),
  });

  const found = [];
  for (const r of records) {
    const id = r.name.slice(0, -suffix.length);
    if (!id) { warn(`${tag} ${r.name} has no module id before "${suffix}", ignored`); continue; }

    found.push({ id, file: pathNormalize(r.file) });
  }
  return found;
}

// the default settings are plain data, so they are imported eagerly: no extra request per module
function sourceCreate(configs) {
  const imports = configs.map(({ file }, i) => `import s${i} from ${JSON.stringify(file)};`);
  const items   = configs.map(({ id }, i) => `  ${JSON.stringify(id)}: s${i}`);
  return `${imports.join('\n')}\nexport default { settings: {\n${items.join(',\n')}\n} };`;
}

export default function sourceConfigScan(options = {}) {
  const { pluginName, root, configDir, suffix, hiddenPrefix, virtualId, reloadDelay } = settingsResolve('sourceConfigScan', options);

  const configRoot = path.resolve(root, configDir);

  let viteConfig;
  let index = null;

  const getConfigs = () =>
    (index ??= scanConfigs({
      configRoot,
      suffix,
      hiddenPrefix,
      tag  : `[${pluginName}]`,
      warn : (msg) => viteConfig.logger.warn(msg),
    }));

  const virtual = virtualModuleCreate(virtualId, () => sourceCreate(getConfigs()));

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
        paths        : [configRoot],
        delay        : reloadDelay,
        virtualIds   : [virtual.resolvedId],
        onInvalidate : () => { index = null; },
        shouldReload : (file, event) => event !== 'change' && pathContain(configRoot, file) && path.basename(file).endsWith(suffix),
      });
    },
  };
}
