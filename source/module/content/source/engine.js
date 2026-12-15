export const activate = (ctx) => ({ root: ctx.settings.get('root'), writable: ctx.settings.get('writable'), label: ctx.settings.get('label'), notice: ctx.settings.get('notice') });
