// Unlit view mode: renders scene meshes with MeshBasicMaterial preserving albedo color/map without scene lighting.
import { MeshBasicMaterial } from 'three';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export const index = 2;

export function activate(ctx) {
  const swap = materialSwapCreate();
  const convert = (m) => new MeshBasicMaterial({
    color       : m?.color ? m.color.clone() : ctx.settings.get('fallbackColor'),
    map         : m?.map ?? null,
    transparent : Boolean(m?.transparent),
    opacity     : m?.opacity ?? 1,
    alphaTest   : m?.alphaTest ?? 0,
    side        : m?.side,
  });

  ctx.scope.add(() => swap.restore());

  return {
    id           : 'unlit',
    beforeRender : ({ scene }) => swap.apply(scene, (_obj, mat) => (Array.isArray(mat) ? mat.map(convert) : convert(mat))),
    afterRender  : () => swap.restore(),
  };
}
