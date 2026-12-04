// GET / PUT to the dev endpoint that serves saved/<folder>/<name>.json. No endpoint (build, preview) = disabled.
// An id with idSeparator becomes a path: "world.ground" is saved/<folder>/world/ground.json, "camera" is saved/<folder>/camera.json.
export function savedFetch({ endpoint, fetch: fetchImpl, idSeparator = '.' }) {
  const enabled = Boolean(endpoint && fetchImpl);
  const pathOf  = (name) => name.split(idSeparator).map(encodeURIComponent).join('/');
  const urlOf   = (folder, name) => `${endpoint}/${encodeURIComponent(folder)}/${pathOf(name)}.json`;

  // every saved file of a folder, fetched once (collect), then answered from memory by read(): one request instead of one per module
  const cache = new Map();   // folder -> Promise of { path -> data } or null
  const collect = (folder) => {
    if (!cache.has(folder)) {
      cache.set(folder, (async () => {
        try {
          const res = await fetchImpl(`${endpoint}/${encodeURIComponent(folder)}`, { cache: 'no-store' });
          return res.ok && res.status !== 204 ? await res.json() : null;
        } catch {
          return null;
        }
      })());
    }
    return cache.get(folder);
  };

  return {
    enabled,
    collect,

    // null when disabled, missing or unreachable. Throws on a file that exists but is not valid JSON.
    async read(folder, name) {
      if (!enabled) return null;

      const all = await collect(folder);
      if (all?.files && Array.isArray(all.invalid)) {
        const key = name.split(idSeparator).join('/');
        if (Object.hasOwn(all.files, key)) return all.files[key];
        if (!all.invalid.includes(key)) return null;   // the collection lists every saved file: not in it = not written yet
        // a file that is not valid JSON: read it alone below, to report it
      }

      let res;
      try {
        res = await fetchImpl(urlOf(folder, name), { cache: 'no-store' });
      } catch {
        return null;
      }
      if (!res.ok || res.status === 204) return null; // 204 = file not written yet

      try {
        return await res.json();
      } catch (err) {
        throw new Error(`[settings] saved/${folder}/${name}.json is not valid JSON: ${err.message}`);
      }
    },

    async write(folder, name, data) {
      if (!enabled) return false;

      try {
        const res = await fetchImpl(urlOf(folder, name), {
          method    : 'PUT',
          headers   : { 'Content-Type': 'application/json' },
          body      : JSON.stringify(data),
          keepalive : true,
        });
        if (res.ok) {
          const all = await collect(folder);
          const key = name.split(idSeparator).join('/');
          if (all?.files) { all.files[key] = data; all.invalid = all.invalid.filter((item) => item !== key); }
        }
        return res.ok;
      } catch {
        return false;
      }
    },
  };
}
