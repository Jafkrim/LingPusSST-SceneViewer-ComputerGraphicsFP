// Opens an infoCard popup showing landmark or object details.
export const appModes = ['playing'];

export function activate(ctx) {
  return {
    async run(target, params = {}) {
      const popup = ctx.service.require('popup');
      const world = ctx.service.get('world');
      const entry = target ? world?.entity(target) : null;
      const title = params.title ?? entry?.object?.name ?? entry?.data?.name ?? ctx.settings.get('defaultTitle');
      const body  = params.body ?? ctx.settings.get('defaultBody');
      const subtitle = params.subtitle ?? entry?.data?.category ?? '';
      return popup.open(ctx.settings.get('popupId'), { title, subtitle, body });
    },
  };
}
