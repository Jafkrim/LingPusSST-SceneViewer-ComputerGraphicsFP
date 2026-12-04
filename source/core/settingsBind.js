import { settingsDiff }  from './lib/settingsDiff.js';
import { settingsMerge } from './lib/settingsMerge.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function settingsBind({ changeEvent }, { saved, save, folder, bus, log }) {
  // defaults < saved/<folder>/<id>.json < runtime. Defaults come from source/config/module/<host>[/<kind>/<file>]Settings.js.
  async function create(id, defaults) {
    const keys   = Object.keys(defaults);
    const stored = keys.length ? ((await saved.read(folder, id)) ?? {}) : {};

    const stale = Object.keys(stored).filter((key) => !(key in defaults));
    if (stale.length) log.warn(`saved/${folder}/${id}.json: unknown settings ignored: ${stale.join(', ')}`);

    let values = settingsMerge(defaults, Object.fromEntries(Object.entries(stored).filter(([key]) => key in defaults)));
    const listeners = new Set();

    const check = (key) => {
      if (!(key in defaults)) throw new Error(`[settings] unknown setting for ${id}: ${key}`);
    };

    function set(key, value) {
      check(key);
      if (same(values[key], value)) return;

      values = { ...values, [key]: value };
      save.schedule(id, settingsDiff(defaults, values));
      for (const listener of [...listeners]) {
        try {
          listener(value, key);
        } catch (error) {
          log.error(`settings listener of "${id}" threw: ${error.message}`);
        }
      }
      bus.emit(changeEvent, { module: id, key, value });
    }

    return {
      get   : (key) => { check(key); return values[key]; },
      all   : () => ({ ...values }),
      set,
      reset : (key) => { for (const name of key === undefined ? keys : [key]) { check(name); set(name, defaults[name]); } },
      onChange(fn, scope) {
        listeners.add(fn);
        const off = () => listeners.delete(fn);
        scope?.add(off);
        return off;
      },
    };
  }

  // one handle per id: the module and the settings screen change the same values
  const handles = new Map();

  function open(id, defaults) {
    if (!handles.has(id)) handles.set(id, create(id, defaults).catch((error) => { handles.delete(id); throw error; }));
    return handles.get(id);
  }

  return { open };
}
