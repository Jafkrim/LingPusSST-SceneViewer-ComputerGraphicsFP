// Reverts the scene to the previous editor history snapshot (Ctrl+Z).
export function activate(ctx) {
  return {
    async run() {
      const editor = ctx.service.require('editor');
      const ok = await editor.history.undo();
      return { ok };
    },
  };
}
