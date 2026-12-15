// The physically based look. Sets the renderer up for it and draws the scene with the active camera.
import * as THREE from 'three';

export function activate(ctx, api) {
  let activeToneMapping = THREE.ACESFilmicToneMapping;
  let activeExposure    = 1;
  let activeShadows     = true;

  const syncRenderer = () => {
    api.renderer.toneMapping         = activeToneMapping;
    api.renderer.toneMappingExposure = activeExposure;
    api.renderer.shadowMap.enabled   = activeShadows;
  };

  const apply = () => {
    const toneMapping = THREE[`${ctx.settings.get('toneMapping')}ToneMapping`];
    if (toneMapping === undefined) throw new Error(`unknown toneMapping "${ctx.settings.get('toneMapping')}"`);

    activeToneMapping = toneMapping;
    activeExposure    = ctx.settings.get('exposure');
    activeShadows     = Boolean(ctx.settings.get('shadows'));
    syncRenderer();
  };

  const before = {
    toneMapping : api.renderer.toneMapping,
    exposure    : api.renderer.toneMappingExposure,
    shadows     : api.renderer.shadowMap.enabled,
  };
  apply();
  ctx.settings.onChange(() => {
    try { apply(); } catch (error) { ctx.log.warn(error.message); }
  });

  ctx.scope.add(() => {
    api.renderer.toneMapping         = before.toneMapping;
    api.renderer.toneMappingExposure = before.exposure;
    api.renderer.shadowMap.enabled   = before.shadows;
  });

  return {
    id: 'pr',
    render() {
      syncRenderer();
      api.renderer.render(api.scene, api.camera);
    },
  };
}
