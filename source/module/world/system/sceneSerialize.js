// Turns the entities in the world back into the scene file format. Returns { serialize() }; the host exposes it as world.serialize().
// Transforms are read from the objects (so an editor can move them); everything else comes from the entity data as loaded.
import { transformRead } from '../lib/transformKeep.js';

export const activate = (ctx, { store }) => ({
  serialize() {
    const decimals = ctx.settings.get('decimals');

    return {
      version  : store.schemaVersion,
      name     : store.info.name ?? '',
      entities : [...store.entities.values()].map(({ data, object }) => ({
        id       : data.id,
        name     : data.name,
        category : data.category,
        ...(data.asset !== undefined && { asset: data.asset }),
        transform: transformRead(object, decimals),
        metadata : structuredClone(data.metadata),
      })),
    };
  },
});
