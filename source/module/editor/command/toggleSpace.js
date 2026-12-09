export function activate(ctx) {
  return {
    run() {
      const editor = ctx.service.require('editor');
      editor.space.toggle();
      return { space: editor.space.get() };
    },
  };
}
