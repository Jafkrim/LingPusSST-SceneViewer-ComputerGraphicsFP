import { fileURLToPath }   from 'node:url';
import { projectRootFind } from './lib/projectRootFind.js';
import { settingsMerge }   from './lib/settingsMerge.js';
import defaults            from '../../config/viteSettings.js';
import fs                  from 'node:fs';
import path                from 'node:path';

let projectRoot = null;
let userLayer   = null;

// the user may set userSettings.root; otherwise it is detected from where this tool lives
const rootGet = () =>
  (projectRoot ??= defaults.userSettings.root
    ?? projectRootFind(path.dirname(fileURLToPath(import.meta.url)), defaults.userSettings.rootMarker));

function userSettingsRead() {
  const { file } = defaults.userSettings;
  const full = path.resolve(rootGet(), file);
  if (!fs.existsSync(full)) return {};

  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    throw new Error(`[settings] ${file} is not valid JSON: ${err.message}`);
  }
}

// defaults < saved/config/vite.json < options passed in vite.config.js. A root left at null becomes the detected project root.
export default function settingsResolve(name, options = {}) {
  const base = defaults[name];
  if (!base) throw new Error(`[settings] unknown plugin: ${name}`);
  userLayer ??= userSettingsRead();

  for (const layer of [userLayer[name], options]) {
    const unknown = Object.keys(layer ?? {}).filter((key) => !(key in base));
    if (unknown.length) throw new Error(`[settings] unknown option for ${name}: ${unknown.join(', ')}`);
  }

  const merged = settingsMerge(base, userLayer[name], options);
  return Object.hasOwn(base, 'root') && merged.root === null ? { ...merged, root: rootGet() } : merged;
}
