import { spawnGuardSplit } from '../lib/spawnGuard.js';

export function activate(ctx, api) {
  return {
    async run() {
      const world = ctx.service.require('world');
      const ids   = api.selection.get();
      if (!ids.length) return { duplicated: [] };

      const { allowed } = spawnGuardSplit(world, ids, ctx.settings.get('protectSpawn'));
      if (!allowed.length) return { duplicated: [] };
      const created = await world.duplicateEntities(allowed);
      if (created.length) api.selection.set(created);
      return { duplicated: created };
    },
  };
}
