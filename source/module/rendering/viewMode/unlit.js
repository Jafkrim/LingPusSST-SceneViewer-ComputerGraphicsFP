// Unlit view mode: renders scene meshes with MeshBasicMaterial preserving albedo color/map without scene lighting.
import { MeshBasicMaterial } from 'three';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export const index = 2;

export function activate(ctx) {
  const swap  = materialSwapCreate();
  const cache = new Map();

  const convert = (m) => {
    let basic = cache.get(m);
    if (!basic) {
      basic = new MeshBasicMaterial({
        color       : m?.color ? m.color.clone() : ctx.settings.get('fallbackColor'),
        map         : m?.map ?? null,
        transparent : Boolean(m?.transparent),
        opacity     : m?.opacity ?? 1,
        alphaTest   : m?.alphaTest ?? 0,
        side        : m?.side,
      });
      cache.set(m, basic);
    } else {
      if (m?.color) basic.color.copy(m.color);
      basic.map         = m?.map ?? null;
      basic.transparent = Boolean(m?.transparent);
      basic.opacity     = m?.opacity ?? 1;
      basic.alphaTest   = m?.alphaTest ?? 0;
      basic.side        = m?.side;
    }
    return basic;
  };

  ctx.scope.add(() => {
    swap.restore();
    for (const mat of cache.values()) mat.dispose();
    cache.clear();
  });

  return {
    id           : 'unlit',
    beforeRender : ({ scene }) => swap.apply(scene, (_obj, mat) => (Array.isArray(mat) ? mat.map(convert) : convert(mat))),
    afterRender  : () => swap.restore(),
  };
}
