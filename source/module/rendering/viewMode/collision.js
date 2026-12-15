// Collision view mode: renders scene meshes as solid flat-shaded collision volumes (using theme token --lp-viewmode-collision) while keeping the sky and viewport guides intact.
import { MeshStandardMaterial } from 'three';
import { readTokenColor } from '../../../ui-kit/style/tokenRead.js';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export const index = 6;

export function activate(ctx) {
  const get      = ctx.settings.get;
  const swap     = materialSwapCreate();
  const tint     = readTokenColor(get('colorToken'), get('fallbackHex'));
  const opacity  = Number(get('opacity'));
  const alpha    = Number.isFinite(opacity) ? opacity : 1;
  const material = new MeshStandardMaterial({
    color             : tint,
    emissive          : tint,
    emissiveIntensity : get('emissiveIntensity'),
    roughness         : get('roughness'),
    metalness         : get('metalness'),
    flatShading       : Boolean(get('flatShading')),
    wireframe         : Boolean(get('wireframe')),
    transparent       : alpha < 1,
    opacity           : alpha,
  });

  const refreshColor = () => {
    const next = readTokenColor(get('colorToken'), get('fallbackHex'));
    material.color.set(next);
    material.emissive.set(next);
  };
  ctx.on('theme:applied', refreshColor);
  ctx.scope.add(() => { swap.restore(); material.dispose(); });

  return {
    id           : 'collision',
    beforeRender : ({ scene }) => swap.apply(scene, () => material),
    afterRender  : () => swap.restore(),
  };
}
