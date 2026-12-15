// Reapplies the next editor history snapshot (Ctrl+Shift+Z / Ctrl+Y).
export function activate(ctx) {
  return {
    async run() {
      const editor = ctx.service.require('editor');
      const ok = await editor.history.redo();
      return { ok };
    },
  };
}
