// cached dynamic import of module and plugin code. Resolves to the module namespace as it is (the caller picks `default`).
// entry.load is null for data-only modules.
export function moduleImport({ onProgress } = {}) {
  const cache = new Map();

  function load(entry) {
    if (!cache.has(entry.id)) {
      const pending = entry.load
        ? entry.load()
        : Promise.resolve({});

      cache.set(entry.id, pending.catch((error) => {
        cache.delete(entry.id);
        throw error;
      }));
    }
    return cache.get(entry.id);
  }

  async function loadAll(entries) {
    let done = 0;
    onProgress?.(done, entries.length);

    return Promise.all(entries.map(async (entry) => {
      try {
        return { entry, module: await load(entry) };
      } catch (error) {
        return { entry, error };
      } finally {
        onProgress?.(++done, entries.length);
      }
    }));
  }

  return { load, loadAll };
}
