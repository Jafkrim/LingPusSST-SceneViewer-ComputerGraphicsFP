// Builds and incrementally updates BVH solids for every entity in store.entities.
export const index = 10;

export function activate(ctx, { store }) {
  const solidsByEntity = new Map();

  const colliderNameOf = (data) => {
    const byType   = ctx.settings.get('colliderByType');
    const fallback = ctx.settings.get('colliderDefault');
    return data.asset?.collision ?? byType[data.asset?.type] ?? fallback;
  };

  function syncEntity(id) {
    const prev = solidsByEntity.get(id);
    if (prev) { prev(); solidsByEntity.delete(id); }
    const entry = store.entities.get(id);
    if (!entry) return;
    const remove = store.solids.add(entry.object, colliderNameOf(entry.data), id);
    solidsByEntity.set(id, remove);
  }

  function removeEntity(id) {
    const prev = solidsByEntity.get(id);
    if (prev) { prev(); solidsByEntity.delete(id); }
  }

  function rebuildAll() {
    for (const remove of solidsByEntity.values()) remove();
    solidsByEntity.clear();
    for (const id of store.entities.keys()) syncEntity(id);

    const { solids, triangles } = store.solids.stats();
    ctx.log.info(`${solids} solids, ${triangles} triangles`);
    if (triangles > ctx.settings.get('triangleWarn')) {
      ctx.log.warn(`${triangles} collision triangles is a lot: give heavy models asset.collision "bounds" or set colliderByType`);
    }
  }

  rebuildAll();

  ctx.on('world:entityAdded', ({ id } = {}) => { if (id) syncEntity(id); });
  ctx.on('world:entityRemoved', ({ id } = {}) => { if (id) removeEntity(id); });
  ctx.on('world:entityTransformed', ({ id, ids } = {}) => {
    for (const item of (ids ?? (id ? [id] : []))) syncEntity(item);
  });
  ctx.on('world:sceneLoaded', rebuildAll);

  ctx.scope.add(() => {
    for (const remove of solidsByEntity.values()) remove();
    solidsByEntity.clear();
  });
}
