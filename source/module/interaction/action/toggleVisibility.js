// Toggles visibility on the targeted entity (or params.targetId).
export const appModes = ['playing'];

export function activate(ctx) {
  return {
    run(target, params = {}) {
      const world = ctx.service.require('world');
      const id    = params.targetId || target;
      const entry = id ? world.entity(id) : null;
      if (!entry?.object) return { toggled: false, reason: 'target not found' };

      entry.object.visible = !entry.object.visible;
      if (ctx.settings.get('emitWorldChange')) ctx.emit('world:changed', { reason: 'toggleVisibility', id });
      return { toggled: true, id, visible: entry.object.visible };
    },
  };
}
