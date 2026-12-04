import { Color } from 'three';

export function activate(ctx, { scene }) {
  const before = scene.background;
  scene.background = new Color(ctx.settings.get('color'));
  ctx.scope.add(() => { scene.background = before; });
}
