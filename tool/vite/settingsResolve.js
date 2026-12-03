import { settingsMerge } from './lib/settingsMerge.js';
import defaults          from './viteSettings.js';
import fs                from 'node:fs';
import path              from 'node:path';

let userLayer = null;

function userSettingsRead() {
  const { root, file } = defaults.userSettings;
  const full = path.resolve(root, file);
  if (!fs.existsSync(full)) return {};

  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    throw new Error(`[settings] ${file} is not valid JSON: ${err.message}`);
  }
}

// defaults < saved/config/vite.json < options passed in vite.config.js
export default function settingsResolve(name, options = {}) {
  const base = defaults[name];
  userLayer ??= userSettingsRead();

  for (const layer of [userLayer[name], options]) {
    const unknown = Object.keys(layer ?? {}).filter((key) => !(key in base));
    if (unknown.length) throw new Error(`[settings] unknown option for ${name}: ${unknown.join(', ')}`);
  }
  return settingsMerge(base, userLayer[name], options);
}
