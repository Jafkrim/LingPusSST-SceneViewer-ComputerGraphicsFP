// GET / PUT to the dev endpoint that serves saved/<folder>/<name>.json. No endpoint (build, preview) = disabled.
// An id with idSeparator becomes a path: "world.ground" is saved/<folder>/world/ground.json, "camera" is saved/<folder>/camera.json.
export function savedFetch({ endpoint, fetch: fetchImpl, idSeparator = '.' }) {
  const enabled = Boolean(endpoint && fetchImpl);
  const pathOf  = (name) => name.split(idSeparator).map(encodeURIComponent).join('/');
  const urlOf   = (folder, name) => `${endpoint}/${encodeURIComponent(folder)}/${pathOf(name)}.json`;

  return {
    enabled,

    // null when disabled, missing or unreachable. Throws on a file that exists but is not valid JSON.
    async read(folder, name) {
      if (!enabled) return null;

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
        return res.ok;
      } catch {
        return false;
      }
    },
  };
}
