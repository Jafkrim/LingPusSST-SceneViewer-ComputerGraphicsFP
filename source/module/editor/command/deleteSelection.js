import { spawnGuardSplit } from '../lib/spawnGuard.js';

export function activate(ctx, api) {
  return {
    run() {
      const world = ctx.service.require('world');
      const ids   = api.selection.get();
      if (!ids.length) return { deleted: 0, skipped: 0 };

      const { allowed, protectedIds } = spawnGuardSplit(world, ids, ctx.settings.get('protectSpawn'));
      api.selection.set(protectedIds);
      let count = 0;
      for (const id of allowed) if (world.removeEntity(id)) count += 1;
      return { deleted: count, skipped: protectedIds.length };
    },
  };
}
