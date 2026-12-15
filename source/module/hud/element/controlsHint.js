// Subtle bottom-left keybind legend for playing mode.
export const appModes = ['playing'];
export const index    = 40;

export function activate(ctx) {
  let rootEl = null;

  const sync = () => {
    if (rootEl) rootEl.hidden = !ctx.settings.get('visible');
  };

  ctx.settings.onChange(sync);
  ctx.scope.add(() => { rootEl = null; });

  return {
    build() {
      const root = document.createElement('div');
      root.className = 'lp-hud-hints';

      for (const item of ctx.settings.get('items') ?? []) {
        const entry = document.createElement('span');
        entry.className = 'lp-hud-hints__item';

        const kbd = document.createElement('kbd');
        kbd.className   = 'lp-hud-hints__key';
        kbd.textContent = item.key;

        const lbl = document.createElement('span');
        lbl.textContent = item.label;

        entry.append(kbd, lbl);
        root.append(entry);
      }

      rootEl = root;
      sync();
      return root;
    },
  };
}
