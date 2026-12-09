export function activate(ctx) {
  return {
    run() {
      const editor = ctx.service.require('editor');
      editor.hud.toggle();
      return { hidden: editor.hud.hidden() };
    },
  };
}
