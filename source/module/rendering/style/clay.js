// Studio matte Clay rendering style for inspecting silhouette, lighting, and surface topology.
import * as THREE from 'three';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export function activate(ctx, api) {
  const get  = ctx.settings.get;
  const swap = materialSwapCreate();

  const clayMat = new THREE.MeshStandardMaterial({
    color       : new THREE.Color(get('clayColor')),
    roughness   : get('roughness'),
    metalness   : get('metalness'),
    flatShading : Boolean(get('flatShading')),
  });

  const before = {
    toneMapping : api.renderer.toneMapping,
    exposure    : api.renderer.toneMappingExposure,
    shadows     : api.renderer.shadowMap.enabled,
  };

  const apply = () => {
    const tm = THREE[`${get('toneMapping')}ToneMapping`] ?? THREE.ACESFilmicToneMapping;
    api.renderer.toneMapping         = tm;
    api.renderer.toneMappingExposure = get('exposure');
    api.renderer.shadowMap.enabled   = Boolean(get('shadows'));
    clayMat.color.set(get('clayColor'));
    clayMat.roughness   = get('roughness');
    clayMat.metalness   = get('metalness');
    clayMat.flatShading = Boolean(get('flatShading'));
    clayMat.needsUpdate = true;
  };

  apply();
  ctx.settings.onChange(apply);

  ctx.scope.add(() => {
    swap.restore();
    clayMat.dispose();
    api.renderer.toneMapping         = before.toneMapping;
    api.renderer.toneMappingExposure = before.exposure;
    api.renderer.shadowMap.enabled   = before.shadows;
  });

  return {
    id: 'clay',
    render() {
      const { renderer, scene, camera, viewMode } = api;
      if (viewMode && viewMode !== 'lit') {
        renderer.render(scene, camera);
        return;
      }
      swap.apply(scene, () => clayMat);
      try {
        renderer.render(scene, camera);
      } finally {
        swap.restore();
      }
    },
  };
}
