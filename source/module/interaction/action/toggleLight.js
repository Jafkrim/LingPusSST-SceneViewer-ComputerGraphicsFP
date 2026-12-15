// Toggles a light entity (or a referenced targetId light) on/off at runtime.
export const appModes = ['playing'];

export function activate(ctx) {
  return {
    run(target, params = {}) {
      const world = ctx.service.require('world');
      const id    = params.targetId || target;
      const entry = id ? world.entity(id) : null;
      if (!entry?.object) return { toggled: false, reason: 'target not found' };

      const obj = entry.object;
      if (obj.isLight) {
        obj.visible = !obj.visible;
        if (obj.visible && obj.intensity <= 0) obj.intensity = ctx.settings.get('fallbackIntensity');
      } else {
        let found = false;
        obj.traverse((child) => {
          if (child.isLight) {
            child.visible = !child.visible;
            found = true;
          }
        });
        if (!found) obj.visible = !obj.visible;
      }

      ctx.emit('world:changed', { reason: 'toggleLight', id });
      return { toggled: true, id, visible: obj.visible };
    },
  };
}
