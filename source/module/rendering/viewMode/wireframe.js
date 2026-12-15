// Wireframe view mode: temporarily toggles wireframe on all non-guide scene materials around each render pass.
import { isSceneGuide } from '../lib/sceneOverride.js';

export const index = 3;

export function activate(ctx) {
  const toggled = [];
  const seen    = new Set();

  const restore = () => {
    for (let i = toggled.length - 1; i >= 0; i -= 1) toggled[i].mat.wireframe = toggled[i].prev;
    toggled.length = 0;
    seen.clear();
  };
  ctx.scope.add(restore);

  return {
    id : 'wireframe',
    beforeRender({ scene }) {
      toggled.length = 0;
      seen.clear();
      scene?.traverse((obj) => {
        if ((!obj.isMesh && !obj.isBatchedMesh) || !obj.visible || isSceneGuide(obj)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m || typeof m.wireframe !== 'boolean' || seen.has(m)) continue;
          seen.add(m);
          toggled.push({ mat: m, prev: m.wireframe });
          m.wireframe = true;
        }
      });
    },
    afterRender : restore,
  };
}
