// The physically based look. Sets the renderer up for it and draws the scene with the camera.
import * as THREE from 'three';

export function activate(ctx, { renderer, scene, camera }) {
  const apply = () => {
    const toneMapping = THREE[`${ctx.settings.get('toneMapping')}ToneMapping`];
    if (toneMapping === undefined) throw new Error(`unknown toneMapping "${ctx.settings.get('toneMapping')}"`);

    renderer.toneMapping         = toneMapping;
    renderer.toneMappingExposure = ctx.settings.get('exposure');
    renderer.shadowMap.enabled   = ctx.settings.get('shadows');
  };

  const before = { toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure, shadows: renderer.shadowMap.enabled };
  apply();   // a wrong value stops the style here; later changes (settings screen) that are wrong only warn
  ctx.settings.onChange(() => {
    try { apply(); } catch (error) { ctx.log.warn(error.message); }
  });

  ctx.scope.add(() => {
    renderer.toneMapping         = before.toneMapping;
    renderer.toneMappingExposure = before.exposure;
    renderer.shadowMap.enabled   = before.shadows;
  });

  return { id: 'pr', render: () => renderer.render(scene, camera) };
}
