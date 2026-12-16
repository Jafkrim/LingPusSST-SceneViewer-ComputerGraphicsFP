// Procedural physical Sky dome + Astronomical Time-of-Day driver + lightweight PMREM fallback (yields to HDRI).
import { Color, PMREMGenerator, Vector3 } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { lerp as numberLerp } from '../../../shared/math/numberLerp.js';
import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { computeSolarState, getLocalClockHours, wrapHours } from '../lib/sunCycle.js';

let activeState = null;

function patchSkyRadiance(skyMesh, initialScale) {
  const mat  = skyMesh.material;
  const frag = mat?.fragmentShader;
  if (!mat || !frag) return;
  mat.uniforms.uRadianceScale = { value: initialScale };
  const anchor = frag.includes('#include <tonemapping_fragment>')
    ? '#include <tonemapping_fragment>'
    : (frag.includes('#include <colorspace_fragment>') ? '#include <colorspace_fragment>' : null);
  if (!anchor) return;
  mat.fragmentShader = `uniform float uRadianceScale;\n${frag.replace(
    anchor,
    `gl_FragColor.rgb *= uRadianceScale;\n${anchor}`,
  )}`;
  mat.needsUpdate = true;
}

function syncFallbackEnvironment(ctx, state) {
  const get      = ctx.settings.get;
  const { scene, store } = state;
  const hasHdri  = Boolean(store.info?.hdri);
  const enabled  = Boolean(get('envFallbackEnabled')) && state.visible;

  if (hasHdri || !enabled) {
    if (state.fallbackEnvRT && scene.environment === state.fallbackEnvRT.texture) {
      scene.environment = null;
    }
    if ('environmentIntensity' in scene && hasHdri) {
      scene.environmentIntensity = 1;
    }
    return;
  }

  const renderer = ctx.service.get('rendering')?.renderer ?? null;
  if (!renderer) return;

  if (!state.fallbackEnvRT) {
    const pmrem   = new PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    state.fallbackEnvRT = pmrem.fromScene(roomEnv, get('envFallbackSigma'));
    roomEnv.dispose();
    pmrem.dispose();
  }

  if (!scene.environment || scene.environment === state.fallbackEnvRT.texture) {
    scene.environment = state.fallbackEnvRT.texture;
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = Number(get('envFallbackIntensity')) || 0;
    }
  }
}

function applySky(ctx, state) {
  const get = ctx.settings.get;
  const { scene, store, skyMesh, beforeBg, sunDir } = state;
  const hasHdri    = Boolean(store.info?.hdri);
  const isPhysical = get('mode') === 'physical';
  const clockMode  = get('clockMode');

  const clockHours = clockMode === 'realtime'
    ? getLocalClockHours(get('timezoneOffsetHours'))
    : state.timeHours;

  const solar = computeSolarState({
    timeHours           : clockHours,
    timeOffsetHours     : get('timeOffsetHours'),
    timezoneOffsetHours : get('timezoneOffsetHours'),
    dayOfYear           : get('dayOfYear'),
    latitude            : get('latitude'),
    longitude           : get('longitude'),
    northYawDeg         : get('northYawDeg'),
  }, sunDir);

  store.timeOfDay = {
    clockMode,
    timeHours           : solar.timeHours,
    localClockHours     : solar.localClockHours,
    solarTimeHours      : solar.solarTimeHours,
    timeOffsetHours     : solar.timeOffsetHours,
    timezoneOffsetHours : solar.timezoneOffsetHours,
    dayOfYear           : solar.dayOfYear,
    latitude            : solar.latitude,
    longitude           : solar.longitude,
    northYawDeg         : solar.northYawDeg,
    azimuthDeg          : solar.azimuthDeg,
    elevationDeg        : solar.elevationDeg,
    declinationDeg      : solar.declinationDeg,
    equationOfTimeMin   : solar.equationOfTimeMin,
    dayFactor           : solar.dayFactor,
    twilightFactor      : solar.twilightFactor,
    nightFactor         : solar.nightFactor,
    sunDirection        : { x: sunDir.x, y: sunDir.y, z: sunDir.z },
  };

  if (hasHdri) {
    skyMesh.visible = false;
  } else if (!state.visible) {
    skyMesh.visible = false;
    scene.background = beforeBg;
  } else if (isPhysical) {
    skyMesh.visible = true;
    scene.background = beforeBg;
    const uniforms = skyMesh.material.uniforms;
    const clampedY = Math.max(get('minSunY'), sunDir.y);
    uniforms.sunPosition.value.set(sunDir.x, clampedY, sunDir.z).normalize();
    uniforms.turbidity.value       = numberLerp(get('nightTurbidity'), get('turbidity'), solar.dayFactor);
    uniforms.rayleigh.value        = numberLerp(get('nightRayleigh'), get('rayleigh'), solar.dayFactor);
    uniforms.mieCoefficient.value  = get('mieCoefficient');
    uniforms.mieDirectionalG.value = get('mieDirectionalG');
    if (uniforms.uRadianceScale) {
      const baseScale = numberLerp(get('nightRadianceScale'), get('dayRadianceScale'), solar.dayFactor);
      uniforms.uRadianceScale.value = numberLerp(baseScale, get('twilightRadianceScale'), solar.twilightFactor);
    }
  } else {
    skyMesh.visible = false;
    scene.background = new Color(get('color'));
  }

  syncFallbackEnvironment(ctx, state);
  ctx.emit('world:timeOfDayChanged', store.timeOfDay);
}

export function activate(ctx, { scene, store }) {
  const get = ctx.settings.get;
  const beforeBg = scene.background;

  const skyMesh = new Sky();
  patchSkyRadiance(skyMesh, get('dayRadianceScale'));
  skyMesh.name = 'EnvironmentSkyDome';
  skyMesh.scale.setScalar(get('skyScale'));
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -1000;
  skyMesh.material.depthTest  = false;
  skyMesh.material.depthWrite = false;
  skyMesh.userData.excludeFromHierarchy = true;
  skyMesh.userData.isEnvironment = true;
  skyMesh.userData.isSky = true;
  scene.add(skyMesh);

  const state = {
    scene,
    store,
    skyMesh,
    beforeBg,
    visible       : Boolean(get('visible') ?? true),
    timeHours     : wrapHours(get('timeHours')),
    sunDir        : new Vector3(),
    fallbackEnvRT : null,
    realtimeAcc   : 0,
  };
  activeState = state;

  applySky(ctx, state);

  ctx.settings.onChange((val, key) => {
    if (key === 'visible') state.visible = Boolean(val);
    if (key === 'timeHours') state.timeHours = wrapHours(val);
    if (key === 'skyScale') skyMesh.scale.setScalar(Number(val) || get('skyScale'));
    if (key === 'envFallbackSigma' && state.fallbackEnvRT) {
      if (scene.environment === state.fallbackEnvRT.texture) scene.environment = null;
      state.fallbackEnvRT.dispose();
      state.fallbackEnvRT = null;
    }
    applySky(ctx, state);
  });

  ctx.on('world:hdriChanged', () => applySky(ctx, state));
  ctx.on('world:setTimeOfDay', (patch = {}) => {
    if (Number.isFinite(patch.timeHours)) {
      state.timeHours = wrapHours(patch.timeHours);
      ctx.settings.set('timeHours', state.timeHours);
    }
    if (typeof patch.clockMode === 'string') ctx.settings.set('clockMode', patch.clockMode);
    if (Number.isFinite(patch.timeOffsetHours)) ctx.settings.set('timeOffsetHours', patch.timeOffsetHours);
    if (Number.isFinite(patch.timezoneOffsetHours)) ctx.settings.set('timezoneOffsetHours', patch.timezoneOffsetHours);
    if (Number.isFinite(patch.dayOfYear)) ctx.settings.set('dayOfYear', patch.dayOfYear);
    if (Number.isFinite(patch.latitude)) ctx.settings.set('latitude', patch.latitude);
    if (Number.isFinite(patch.longitude)) ctx.settings.set('longitude', patch.longitude);
    if (Number.isFinite(patch.northYawDeg)) ctx.settings.set('northYawDeg', patch.northYawDeg);
    applySky(ctx, state);
  });

  store.environments?.set('sky', {
    id         : 'sky',
    label      : 'Sky Backdrop',
    getVisible : () => state.visible,
    setVisible(next) {
      state.visible = Boolean(next);
      ctx.settings.set('visible', state.visible);
      applySky(ctx, state);
    },
  });

  ctx.scope.add(() => {
    if (activeState === state) activeState = null;
    store.environments?.delete('sky');
    store.timeOfDay = null;
    if (state.fallbackEnvRT) {
      if (scene.environment === state.fallbackEnvRT.texture) scene.environment = null;
      state.fallbackEnvRT.dispose();
      state.fallbackEnvRT = null;
    }
    objectDispose(skyMesh);
    if (!store.info?.hdri) scene.background = beforeBg;
  });
}

export function update(ctx, frame) {
  if (!activeState) return;
  if (!activeState.fallbackEnvRT && !activeState.store.info?.hdri && activeState.visible && ctx.settings.get('envFallbackEnabled')) {
    syncFallbackEnvironment(ctx, activeState);
  }
  const mode = ctx.settings.get('clockMode');
  if (mode === 'simulated') {
    const dt = frame.gameDt ?? 0;
    if (dt <= 0) return;
    activeState.timeHours = wrapHours(activeState.timeHours + dt * ctx.settings.get('cycleSpeed'));
    applySky(ctx, activeState);
  } else if (mode === 'realtime') {
    activeState.realtimeAcc += frame.rawDt ?? 0;
    if (activeState.realtimeAcc >= ctx.settings.get('realtimeSyncInterval')) {
      activeState.realtimeAcc = 0;
      applySky(ctx, activeState);
    }
  }
}
