// Lighting view mode: uniform matte clay override so direct/indirect lighting and shadows stand out clearly.
import { MeshStandardMaterial } from 'three';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export const index = 4;

export function activate(ctx) {
  const swap = materialSwapCreate();
  const mat  = new MeshStandardMaterial({
    color     : ctx.settings.get('color'),
    roughness : ctx.settings.get('roughness'),
    metalness : ctx.settings.get('metalness'),
  });

  ctx.scope.add(() => { swap.restore(); mat.dispose(); });

  return {
    id           : 'lighting',
    beforeRender : ({ scene }) => swap.apply(scene, () => mat),
    afterRender  : () => swap.restore(),
  };
}
