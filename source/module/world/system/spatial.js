// Makes the entities of the loaded scene solid. For each entity it picks a collider plugin (world/collider/<name>.js) and adds the result to api.store.solids.
// The collider is chosen by, in this order: asset.collision of the entity (a collider name), the setting colliderByType (asset type -> collider name), colliderDefault.
// An entity without geometry (a marker) simply has no solid. Runs after the scene load (index), and everything is removed again with the world.
export const index = 10;

export function activate(ctx, { store }) {
  const byType   = ctx.settings.get('colliderByType');
  const fallback = ctx.settings.get('colliderDefault');

  for (const [id, { data, object }] of store.entities) {
    const name = data.asset?.collision ?? byType[data.asset?.type] ?? fallback;
    ctx.scope.add(store.solids.add(object, name, id));
  }

  const { solids, triangles } = store.solids.stats();
  ctx.log.info(`${solids} solids, ${triangles} triangles`);
  if (triangles > ctx.settings.get('triangleWarn')) {
    ctx.log.warn(`${triangles} collision triangles is a lot: give heavy models asset.collision "bounds" or set colliderByType`);
  }
}
