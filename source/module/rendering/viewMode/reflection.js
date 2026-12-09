// Reflection view mode: chrome mirror material override to inspect HDRI / specular environment reflections.
import { MeshStandardMaterial } from 'three';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export const index = 5;

export function activate(ctx) {
  const swap = materialSwapCreate();
  const mat  = new MeshStandardMaterial({
    color     : ctx.settings.get('color'),
    roughness : ctx.settings.get('roughness'),
    metalness : ctx.settings.get('metalness'),
  });

  ctx.scope.add(() => { swap.restore(); mat.dispose(); });

  return {
    id           : 'reflection',
    beforeRender : ({ scene }) => swap.apply(scene, () => mat),
    afterRender  : () => swap.restore(),
  };
}
