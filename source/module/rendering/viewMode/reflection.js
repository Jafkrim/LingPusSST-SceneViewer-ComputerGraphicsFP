// Reflection view mode: mirror-like metallic override to inspect HDRI reflections and normal continuity.
// No fallback environment map: without an HDRI the mirror shows nothing (black).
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

  ctx.scope.add(() => {
    swap.restore();
    mat.dispose();
  });

  return {
    id : 'reflection',
    beforeRender({ scene }) {
      swap.apply(scene, () => mat);
    },
    afterRender() {
      swap.restore();
    },
  };
}
