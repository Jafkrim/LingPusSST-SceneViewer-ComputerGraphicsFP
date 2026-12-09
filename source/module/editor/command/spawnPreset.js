export function activate(ctx, api) {
  return {
    async run({ kind = 'shape', type = 'cube', label, position } = {}) {
      const world   = ctx.service.require('world');
      const spawned = await world.spawnPreset(kind, type, { label, position });
      if (spawned && ctx.settings.get('selectOnSpawn')) api.selection.set([spawned.data.id]);
      return spawned ? { id: spawned.data.id } : null;
    },
  };
}
