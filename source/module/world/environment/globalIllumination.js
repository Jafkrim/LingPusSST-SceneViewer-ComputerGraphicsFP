// Surface-Cache Global Illumination environment plugin: caches static surfels and injects smooth SH LightProbe bounce lighting.
import { LightProbe, SphericalHarmonics3 } from 'three';
import { buildSurfaceCache, evaluateSurfaceCacheSH } from '../lib/surfaceCacheGi.js';

let activeState = null;

function sampleSceneLights(scene, defaults) {
  let sunColor      = defaults.fallbackSunColor;
  let sunIntensity  = 1.0;
  let skyColor      = defaults.fallbackSkyColor;
  let groundColor   = defaults.fallbackGndColor;
  let hemiIntensity = 0.32;

  scene.traverse((obj) => {
    if (!obj.visible) return;
    if (obj.isDirectionalLight && obj.userData?.isEnvironment) {
      sunColor     = `#${obj.color.getHexString()}`;
      sunIntensity = obj.intensity;
    } else if (obj.isHemisphereLight && obj.userData?.isEnvironment) {
      skyColor      = `#${obj.color.getHexString()}`;
      groundColor   = `#${obj.groundColor.getHexString()}`;
      hemiIntensity = obj.intensity;
    }
  });

  return { sunColor, sunIntensity, skyColor, groundColor, hemiIntensity };
}

// glTF models are drawn through the BatchedMesh pool, so they are not meshes under the entities root.
// Hand their template geometry and per-instance world matrix to the surface cache instead.
function batchedSources(store) {
  const pool = store.batchPool;
  if (!pool) return [];
  const sources = [];
  for (const [id, { object }] of store.entities) {
    if (!object?.userData?.isBatchedProxy || !object.visible) continue;
    const rec = pool.getProxyRenderParts(id);
    if (!rec) continue;
    rec.proxy.updateWorldMatrix(true, false);
    for (const part of rec.parts) {
      sources.push({ geometry: part.geometry, matrixWorld: rec.proxy.matrixWorld.clone(), material: part.material });
    }
  }
  return sources;
}

function refreshGI(ctx, state) {
  const get = ctx.settings.get;
  if (!state.enabled) {
    state.probe.visible = false;
    return;
  }

  if (state.cacheDirty) {
    state.surfels    = buildSurfaceCache([state.store.roots?.entities ?? state.scene], get('sampleBudget'), get('defaultAlbedo'), batchedSources(state.store));
    state.cacheDirty = false;
  }

  const tod = state.store.timeOfDay;
  const lightSample = sampleSceneLights(state.scene, {
    fallbackSunColor : get('fallbackSunColor'),
    fallbackSkyColor : get('fallbackSkyColor'),
    fallbackGndColor : get('fallbackGndColor'),
  });

  evaluateSurfaceCacheSH(state.surfels, {
    sunDirection    : tod?.sunDirection ?? { x: 0.4, y: 0.8, z: 0.4 },
    sunColor        : lightSample.sunColor,
    sunIntensity    : lightSample.sunIntensity,
    skyColor        : lightSample.skyColor,
    groundColor     : lightSample.groundColor,
    hemiIntensity   : lightSample.hemiIntensity,
    bounceIntensity : Math.min(get('maxProbeIntensity'), Math.max(0, Number(get('bounceIntensity')) || 0)),
    sunBounceWeight : get('sunBounceWeight'),
    skyBounceWeight : get('skyBounceWeight'),
  }, state.sh);

  state.probe.sh.copy(state.sh);
  state.probe.intensity = 1.0;
  state.probe.visible   = state.surfels.length > 0 && get('bounceIntensity') > 0;
  state.radianceDirty   = false;
}

export function activate(ctx, { scene, store }) {
  const get = ctx.settings.get;

  const sh    = new SphericalHarmonics3();
  const probe = new LightProbe(sh, 1.0);
  probe.name = 'EnvironmentSurfaceCacheGI';
  probe.visible = Boolean(get('enabled'));
  probe.userData.excludeFromHierarchy = true;
  probe.userData.isEnvironment = true;
  scene.add(probe);

  const state = {
    scene,
    store,
    probe,
    sh,
    enabled       : Boolean(get('enabled')),
    surfels       : [],
    cacheDirty    : true,
    radianceDirty : true,
    accumDt       : 0,
  };
  activeState = state;

  refreshGI(ctx, state);

  ctx.on('world:sceneLoaded', () => { state.cacheDirty = true; state.radianceDirty = true; });
  ctx.on('world:changed', () => { state.cacheDirty = true; state.radianceDirty = true; });
  ctx.on('world:timeOfDayChanged', () => { state.radianceDirty = true; });

  ctx.settings.onChange((val, key) => {
    if (key === 'enabled') state.enabled = Boolean(val);
    if (key === 'sampleBudget') state.cacheDirty = true;
    state.radianceDirty = true;
    refreshGI(ctx, state);
  });

  store.environments?.set('globalIllumination', {
    id         : 'globalIllumination',
    label      : 'Surface-Cache GI',
    getVisible : () => state.enabled,
    setVisible(next) {
      state.enabled = Boolean(next);
      ctx.settings.set('enabled', state.enabled);
      state.radianceDirty = true;
      refreshGI(ctx, state);
    },
  });

  ctx.scope.add(() => {
    if (activeState === state) activeState = null;
    store.environments?.delete('globalIllumination');
    scene.remove(probe);
  });
}

export function update(ctx, frame) {
  if (!activeState || !activeState.enabled) return;
  if (!activeState.cacheDirty && !activeState.radianceDirty) return;
  activeState.accumDt += frame.rawDt ?? 0;
  if (activeState.accumDt < ctx.settings.get('updateInterval')) return;
  activeState.accumDt = 0;
  refreshGI(ctx, activeState);
}
