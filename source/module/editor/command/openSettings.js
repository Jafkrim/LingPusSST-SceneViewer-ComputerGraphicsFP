export function activate(ctx) {
  return {
    async run() {
      const popup = ctx.service.get('popup');
      if (!popup) return { opened: false };
      await popup.open('settingsModal', {});
      return { opened: true };
    },
  };
}
