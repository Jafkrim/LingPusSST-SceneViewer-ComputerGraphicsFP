import { directoryScan }       from './lib/directoryScan.js';
import { exportRead }          from './lib/exportRead.js';
import { fileWatch }           from './lib/fileWatch.js';
import { hiddenCheck }         from './lib/hiddenCheck.js';
import { pathContain }         from './lib/pathContain.js';
import { pathNormalize }       from './lib/pathNormalize.js';
import { virtualModuleCreate } from './lib/virtualModuleCreate.js';
import fs                      from 'node:fs';
import path                    from 'node:path';
import settingsResolve         from './settingsResolve.js';

// The folders mirror source/module:
//   <configRoot>/<host>/<host><suffix>             settings of the host        (camera/cameraSettings.js      -> id "camera")
//   <configRoot>/<host>/<kind>/<file><suffix>      settings of a plugin        (camera/mode/walkSettings.js   -> id "camera.walk")
function scanConfigs({ configRoot, suffix, idSeparator, hiddenPrefix, tag, warn }) {
  const records = directoryScan(configRoot, {
    accept: (r) => r.name.endsWith(suffix) && ![...r.dirs, r.name].some((part) => hiddenCheck(part, hiddenPrefix)),
  });

  const found = [];
  const seen  = new Map();
  for (const r of records) {
    const base = r.name.slice(0, -suffix.length);
    const file = pathNormalize(r.file);
    let id;

    if (!base) {
      warn(`${tag} ${r.rel} has no name before "${suffix}", ignored`);
      continue;
    } else if (r.dirs.length === 0) {
      warn(`${tag} ${r.rel} is not inside a host folder, ignored (use <host>/${base}${suffix} for a host or <host>/<kind>/${base}${suffix} for a plugin)`);
      continue;
    } else if (r.dirs.length === 1) {
      if (base !== r.dirs[0]) { warn(`${tag} ${r.rel}: the settings of host "${r.dirs[0]}" must be named ${r.dirs[0]}${suffix}, ignored`); continue; }
      id = base;
    } else if (r.dirs.length === 2) {
      if (base.includes(idSeparator)) { warn(`${tag} ${r.rel}: a settings file name cannot contain "${idSeparator}", ignored`); continue; }
      id = `${r.dirs[0]}${idSeparator}${base}`;
    } else {
      warn(`${tag} ${r.rel} is nested too deep, ignored (<host>/<kind>/<file>${suffix} at most)`);
      continue;
    }

    if (seen.has(id)) { warn(`${tag} settings id "${id}" is in both ${seen.get(id)} and ${r.rel}, the second is ignored`); continue; }
    seen.set(id, r.rel);
    found.push({ id, file, rel: r.rel });
  }
  return found;
}

// The optional `export const <uiExport> = { <setting>: { type, ... } }` of a settings file describes how the settings screen shows its settings.
// It is read from the source text without running the file, so it must be a plain literal. Which keys and types are valid is checked at boot.
function uiRead({ file, rel }, { uiExport, tag, warn }) {
  const read = exportRead(fs.readFileSync(file, 'utf8'), uiExport);
  if (!read.found) return null;
  if (read.error) { warn(`${tag} ${rel}: \`${uiExport}\` ${read.error}, ignored`); return null; }
  if (read.value === null || typeof read.value !== 'object' || Array.isArray(read.value)) { warn(`${tag} ${rel}: \`${uiExport}\` must be an object, ignored`); return null; }
  return read.value;
}

// the default settings are plain data, so they are imported eagerly: no extra request per module
// ui: settings id -> the `ui` description of its file (only the ids that have one)
function sourceCreate(configs, uiOptions) {
  const imports = configs.map(({ file }, i) => `import s${i} from ${JSON.stringify(file)};`);
  const items   = configs.map(({ id }, i) => `  ${JSON.stringify(id)}: s${i}`);
  const ui      = configs.flatMap((config) => {
    const value = uiRead(config, uiOptions);
    return value ? [`  ${JSON.stringify(config.id)}: ${JSON.stringify(value)}`] : [];
  });
  return `${imports.join('\n')}\nexport default { settings: {\n${items.join(',\n')}\n}, ui: {\n${ui.join(',\n')}\n} };`;
}

export default function sourceConfigScan(options = {}) {
  const { pluginName, root, configDir, suffix, idSeparator, hiddenPrefix, uiExport, virtualId, reloadDelay } = settingsResolve('sourceConfigScan', options);

  const configRoot = path.resolve(root, configDir);

  let viteConfig;
  let index = null;

  const getConfigs = () =>
    (index ??= scanConfigs({
      configRoot,
      suffix,
      idSeparator,
      hiddenPrefix,
      tag  : `[${pluginName}]`,
      warn : (msg) => viteConfig.logger.warn(msg),
    }));

  const virtual = virtualModuleCreate(virtualId, () =>
    sourceCreate(getConfigs(), { uiExport, tag: `[${pluginName}]`, warn: (msg) => viteConfig.logger.warn(msg) }));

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
