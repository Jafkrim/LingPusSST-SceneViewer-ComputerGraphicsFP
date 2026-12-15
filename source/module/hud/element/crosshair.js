// Centered player crosshair reticle that highlights when aiming at an interactive target.
export const appModes = ['playing'];
export const index    = 10;

export function activate(ctx) {
  let rootEl = null;

  const applyStyle = () => {
    if (!rootEl) return;
    const get = ctx.settings.get;
    rootEl.hidden = !get('visible');
    rootEl.style.setProperty('--lp-hud-crosshair-size', `${get('size')}px`);
    rootEl.style.setProperty('--lp-hud-crosshair-thick', `${get('thickness')}px`);
    rootEl.style.setProperty('--lp-hud-crosshair-dot', `${get('dotSize')}px`);
    rootEl.style.opacity = String(get('opacity'));
  };

  ctx.on('interaction:focusChanged', ({ target } = {}) => {
    rootEl?.classList.toggle('is-interactive', Boolean(target));
  });

  ctx.settings.onChange(applyStyle);
  ctx.scope.add(() => { rootEl = null; });

  return {
    build() {
      const root = document.createElement('div');
      root.className = 'lp-hud-crosshair';

      const dot = document.createElement('span');
      dot.className = 'lp-hud-crosshair__dot';

      const hBar = document.createElement('span');
      hBar.className = 'lp-hud-crosshair__h';

      const vBar = document.createElement('span');
      vBar.className = 'lp-hud-crosshair__v';

      root.append(hBar, vBar, dot);
      rootEl = root;
      applyStyle();
      const focused = ctx.service.get('interaction')?.focused?.();
      rootEl.classList.toggle('is-interactive', Boolean(focused));
      return root;
    },
  };
}
