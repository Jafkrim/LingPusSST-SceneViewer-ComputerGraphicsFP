export function activate(ctx, api) {
  return {
    async run() {
      const world = ctx.service.require('world');
      const ids   = api.selection.get();
      if (!ids.length) return { duplicated: [] };
      const created = await world.duplicateEntities(ids);
      if (created.length) api.selection.set(created);
      return { duplicated: created };
    },
  };
}
