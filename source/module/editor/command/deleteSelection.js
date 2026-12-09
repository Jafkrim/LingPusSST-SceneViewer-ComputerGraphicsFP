export function activate(ctx, api) {
  return {
    run() {
      const world = ctx.service.require('world');
      const ids   = api.selection.get();
      if (!ids.length) return { deleted: 0 };
      api.selection.set([]);
      let count = 0;
      for (const id of ids) if (world.removeEntity(id)) count += 1;
      return { deleted: count };
    },
  };
}
