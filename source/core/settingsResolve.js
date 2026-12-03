import { settingsMerge } from './lib/settingsMerge.js';
import defaults          from '../config/coreSettings.js';

let userLayer = {};

// saved/config/core.json, fetched once by bootStart before any other system resolves its settings
export function settingsLayerSet(layer) {
  userLayer = layer !== null && typeof layer === 'object' && !Array.isArray(layer) ? layer : {};
}

// defaults < saved/config/core.json < options passed in code
export default function settingsResolve(name, options = {}) {
  const base = defaults[name];
  if (!base) throw new Error(`[settings] unknown system: ${name}`);

  for (const layer of [userLayer[name], options]) {
    const unknown = Object.keys(layer ?? {}).filter((key) => !(key in base));
    if (unknown.length) throw new Error(`[settings] unknown option for ${name}: ${unknown.join(', ')}`);
  }
  return settingsMerge(base, userLayer[name], options);
}
