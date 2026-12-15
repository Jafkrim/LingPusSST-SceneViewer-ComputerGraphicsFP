// Reflection view mode: mirror-like metallic override to inspect IBL/HDRI reflections and normal continuity.
import { MeshStandardMaterial, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export const index = 5;

export function activate(ctx) {
  const swap = materialSwapCreate();
  const mat  = new MeshStandardMaterial({
    color     : ctx.settings.get('color'),
    roughness : ctx.settings.get('roughness'),
    metalness : ctx.settings.get('metalness'),
  });

  let fallbackEnvRT  = null;
  let swappedScene   = null;
  let prevEnv        = null;

  const ensureFallbackEnv = (renderer) => {
    if (fallbackEnvRT) return fallbackEnvRT.texture;
    const pmrem   = new PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    fallbackEnvRT = pmrem.fromScene(roomEnv, ctx.settings.get('fallbackEnvSigma'));
    roomEnv.dispose();
    pmrem.dispose();
    return fallbackEnvRT.texture;
  };

  const restoreEnv = () => {
    if (swappedScene) {
      swappedScene.environment = prevEnv;
      swappedScene = null;
      prevEnv      = null;
    }
  };

  ctx.scope.add(() => {
    swap.restore();
    restoreEnv();
    fallbackEnvRT?.dispose();
    fallbackEnvRT = null;
    mat.dispose();
  });

  return {
    id : 'reflection',
    beforeRender({ renderer, scene }) {
      if (scene && !scene.environment && renderer) {
        swappedScene      = scene;
        prevEnv           = scene.environment;
        scene.environment = ensureFallbackEnv(renderer);
      }
      swap.apply(scene, () => mat);
    },
    afterRender() {
      swap.restore();
      restoreEnv();
    },
  };
}
