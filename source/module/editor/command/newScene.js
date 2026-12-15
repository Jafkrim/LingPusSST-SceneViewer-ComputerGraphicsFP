// Starts an empty scene, then places the entities listed in the "seed" setting (for example the player start).
export function activate(ctx, api) {
  return {
    async run(params = {}) {
      const popup  = ctx.service.get('popup');
      const world  = ctx.service.require('world');
      if (!params.skipConfirm && popup) {
        const res = await popup.open('confirm', {
          title        : ctx.settings.get('title'),
          message      : ctx.settings.get('confirmMessage'),
          confirmLabel : ctx.settings.get('confirmLabel'),
        });
        if (!res?.value?.confirmed) return { cancelled: true };
      }
      api.selection.set([]);
      world.newScene(params.name ?? ctx.settings.get('defaultName'));
      for (const seed of ctx.settings.get('seed') ?? []) await world.spawnEntity(structuredClone(seed));
      ctx.service.get('editor')?.history.reset();
      ctx.service.get('camera')?.setMode('surveyor');
      return { name: world.sceneName() };
    },
  };
}
