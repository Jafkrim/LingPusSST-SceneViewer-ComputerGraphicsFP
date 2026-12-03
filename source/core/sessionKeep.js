import { callThrottle } from './lib/callThrottle.js';
import { storageWrap }  from './lib/storageWrap.js';

export default function sessionKeep({ prefix, version, throttle }, env = globalThis) {
  const store  = storageWrap(() => env.localStorage);
  const spaces = new Map();
  const keyOf  = (namespace) => `${prefix}.${namespace}`;

  function load(namespace) {
    if (spaces.has(namespace)) return spaces.get(namespace);

    let data = {};
    const raw = store.get(keyOf(namespace));
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.v === version && parsed.data && typeof parsed.data === 'object') data = parsed.data;
      } catch { /* damaged entry: start empty */ }
    }

    const space = { data, dirty: false };
    spaces.set(namespace, space);
    return space;
  }

  function flush() {
    for (const [namespace, space] of spaces) {
      if (!space.dirty) continue;
      try {
        if (store.set(keyOf(namespace), JSON.stringify({ v: version, data: space.data }))) space.dirty = false;
      } catch { /* value not serializable: keep it in memory only */ }
    }
  }

  const save = callThrottle(flush, throttle);

  function open(namespace) {
    const space = load(namespace);
    const touch = () => { space.dirty = true; save(); };

    return {
      get    : (key, fallback = null) => (Object.hasOwn(space.data, key) ? space.data[key] : fallback),
      set    : (key, value) => { space.data[key] = value; touch(); },
      remove : (key) => { delete space.data[key]; touch(); },
      clear  : () => { space.data = {}; touch(); },
    };
  }

  function clear(namespace) {
    const space = load(namespace);
    space.data  = {};
    space.dirty = false;
    store.remove(keyOf(namespace));
  }

  return {
    open,
    flush,
    clear,
    dispose() {
      save.cancel();
      flush();
    },
  };
}
