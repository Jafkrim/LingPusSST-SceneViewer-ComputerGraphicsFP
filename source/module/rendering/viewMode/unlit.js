// Unlit view mode: renders scene meshes with cached MeshBasicMaterial preserving albedo color/map without scene lighting.
import { Color, FrontSide, MeshBasicMaterial } from 'three';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export const index = 2;

export function activate(ctx) {
  const swap  = materialSwapCreate();
  const cache = new Map();

  const convert = (m) => {
    if (!m) return null;
    let basic = cache.get(m);
    if (!basic) {
      basic = new MeshBasicMaterial({
        color        : m.color ? m.color.clone() : new Color(ctx.settings.get('fallbackColor')),
        map          : m.map ?? null,
        transparent  : Boolean(m.transparent),
        opacity      : m.opacity ?? 1,
        alphaTest    : m.alphaTest ?? 0,
        vertexColors : Boolean(m.vertexColors),
        side         : m.side ?? FrontSide,
        toneMapped   : false,
      });
      cache.set(m, basic);
    } else {
      if (m.color) basic.color.copy(m.color);
      if (basic.map !== (m.map ?? null)) { basic.map = m.map ?? null; basic.needsUpdate = true; }
      basic.transparent = Boolean(m.transparent);
      basic.opacity     = m.opacity ?? 1;
      basic.side        = m.side ?? FrontSide;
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
