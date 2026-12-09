import { Color } from 'three';

export function activate(ctx, { scene, store }) {
  const before = scene.background;
  let visible  = Boolean(ctx.settings.get('visible') ?? true);

  const sync = () => {
    if (store.info?.hdri) return;
    scene.background = visible ? new Color(ctx.settings.get('color')) : before;
  };
  sync();

  ctx.settings.onChange((val, key) => {
    if (key === 'visible') visible = Boolean(val);
    sync();
  });

  store.environments?.set('sky', {
    id         : 'sky',
    label      : 'Sky Backdrop',
    getVisible : () => visible,
    setVisible(next) {
      visible = Boolean(next);
      ctx.settings.set('visible', visible);
      sync();
    },
  });

  ctx.scope.add(() => {
    store.environments?.delete('sky');
    if (!store.info?.hdri) scene.background = before;
  });
}
