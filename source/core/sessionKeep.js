import { callThrottle } from './lib/callThrottle.js';
import { sessionSlug }  from './lib/sessionSlug.js';
import { storageWrap }  from './lib/storageWrap.js';

// The session: what a module keeps between page loads, in its own namespace (ctx.session: get / set / remove / clear).
// A key "<group>/<rest>" (the last groupSeparator splits it; the camera uses "<scene id>/<mode>") is filed under its group:
//   dev server up:  saved/<folder>/<slug of group>/<namespace>.json  = { v, group, data: { <rest>: value } }   (a namespace "camera.walk" becomes camera/walk.json;
//                   the slug of the group "lingPusITS:lingpus-2026" is the two folders lingpusits/lingpus-2026)
//   no endpoint:    the browser's localStorage, one entry per group and namespace
// A key without a group stays in localStorage (the launch request of a reload, which belongs to one tab and one visit).
// extra: { saved, files, idSeparator, warn }
//   saved        the client of the saved-sync endpoint (savedFetch). files: everything of its folder, read once at boot ({ "<slug>/<namespace path>": file }), so reads stay synchronous.
//   When a write is refused the session of this page switches to localStorage and says so once.
export default function sessionKeep({ prefix, version, throttle, folder, groupSeparator, slug }, env = globalThis, { saved = null, files = {}, idSeparator = '.', warn = () => {} } = {}) {
  const store  = storageWrap(() => env.localStorage);
  const spaces = new Map();
  let remote   = Boolean(saved?.enabled);

  const isObject = (value) => value !== null && typeof value === 'object';
  const pathOf   = (namespace) => namespace.split(idSeparator).join('/');
  const slugOf   = (group) => sessionSlug(group, slug);
  const fileKey  = (space) => `${slugOf(space.group)}/${pathOf(space.namespace)}`;
  const fileName = (space) => `${slugOf(space.group).split('/').join(idSeparator)}${idSeparator}${space.namespace}`;   // savedFetch turns every idSeparator into a folder level
  const localKey = (space) => (space.group === null ? `${prefix}.${space.namespace}` : `${prefix}.${space.namespace}${groupSeparator}${space.group}`);
  const viaFile  = (space) => remote && space.group !== null;

  const split = (key) => {
    const at = key.lastIndexOf(groupSeparator);
    return at > 0 ? [key.slice(0, at), key.slice(at + groupSeparator.length)] : [null, key];
  };

  function entryOf(space) {
    if (viaFile(space)) return files[fileKey(space)];

    const raw = store.get(localKey(space));
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }   // damaged entry: start empty
  }

  function load(namespace, group) {
    const id = `${namespace}\u0000${group ?? ''}`;
    if (spaces.has(id)) return spaces.get(id);

    const space = { namespace, group, data: {}, dirty: false };
    const entry = entryOf(space);
    if (entry?.v === version && isObject(entry.data)) {
      if (space.group === null || entry.group === space.group) space.data = entry.data;
      else warn(`session: saved/${folder}/${fileKey(space)}.json belongs to "${entry.group}", not "${space.group}": it is replaced at the next save`);
    }

    spaces.set(id, space);
    return space;
  }

  // true: handed over (a refused file write is handled when the answer comes)
  function persist(space) {
    const payload = { v: version, ...(space.group !== null && { group: space.group }), data: space.data };

    if (viaFile(space)) {
      const empty = Object.keys(space.data).length === 0;   // {} removes the file and its empty folders
      saved.write(folder, fileName(space), empty ? {} : payload).then((ok) => {
        if (ok) return;
        remote = false;
        warn(`session: could not write saved/${folder}/${fileKey(space)}.json, the session is kept in the browser instead`);
        space.dirty = true;
        save();
      });
      return true;
    }
    return store.set(localKey(space), JSON.stringify(payload));
  }

  function flush() {
    for (const space of spaces.values()) {
      if (!space.dirty) continue;
      try {
        if (persist(space)) space.dirty = false;
      } catch { /* value not serializable: keep it in memory only */ }
    }
  }

  const save  = callThrottle(flush, throttle);
  const touch = (space) => { space.dirty = true; save(); };

  // every space of a namespace: the loaded ones and the files of other groups that were read at boot
  function spacesOf(namespace) {
    if (remote) {
      for (const [key, entry] of Object.entries(files)) {
        if (typeof entry?.group === 'string' && key.endsWith(`/${pathOf(namespace)}`)) load(namespace, entry.group);
      }
    }
    return [...spaces.values()].filter((space) => space.namespace === namespace);
  }

  function open(namespace) {
    return {
      get(key, fallback = null) {
        const [group, rest] = split(key);
        const space = load(namespace, group);
        if (Object.hasOwn(space.data, rest)) return space.data[rest];

        // sessions of an earlier version kept the whole key in the browser: still read until the first save moves it
        const old = group === null ? null : load(namespace, null);
        return old && Object.hasOwn(old.data, key) ? old.data[key] : fallback;
      },

      set(key, value) {
        const [group, rest] = split(key);
        const space = load(namespace, group);
        space.data[rest] = value;
        touch(space);

        if (group === null) return;
        const old = load(namespace, null);
        if (Object.hasOwn(old.data, key)) { delete old.data[key]; touch(old); }
      },

      remove(key) {
        const [group, rest] = split(key);
        const space = load(namespace, group);
        delete space.data[rest];
        touch(space);

        if (group === null) return;
        const old = load(namespace, null);
        if (Object.hasOwn(old.data, key)) { delete old.data[key]; touch(old); }
      },

      clear() {
        for (const space of spacesOf(namespace)) { space.data = {}; touch(space); }
      },
    };
  }

  function clear(namespace) {
    for (const space of spacesOf(namespace)) {
      space.data  = {};
      space.dirty = false;
      if (viaFile(space)) saved.write(folder, fileName(space), {});
      else store.remove(localKey(space));
    }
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
