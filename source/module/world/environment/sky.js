// Procedural physical Sky dome + Astronomical Daycycle driver (yields automatically when HDRI is active).
import { Color, Vector3 } from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { lerp as numberLerp } from '../../../shared/math/numberLerp.js';
import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { computeAstronomicalSolarState, readRealtimeClock, wrapHours } from '../lib/sunCycle.js';

let activeState = null;

function applySky(ctx, state) {
  const get = ctx.settings.get;
  const { scene, store, skyMesh, beforeBg, sunDir } = state;
  const hasHdri    = Boolean(store.info?.hdri);
  const isPhysical = get('mode') === 'physical';
  const clockMode  = get('clockMode');

  let baseHours = state.timeHours;
  let dayOfYear = get('dayOfYear');
  if (clockMode === 'realtime') {
    const live = readRealtimeClock(get('timezoneOffsetHours'));
    baseHours  = live.timeHours;
    dayOfYear  = live.dayOfYear;
    state.timeHours = baseHours;
  }

  const solar = computeAstronomicalSolarState({
    timeHours           : baseHours,
    timeOffsetHours     : get('timeOffsetHours'),
    timezoneOffsetHours : get('timezoneOffsetHours'),
    dayOfYear,
    latitude            : get('latitude'),
    longitude           : get('longitude'),
    northYawDeg         : get('northYawDeg'),
  }, sunDir);

  store.timeOfDay = {
    clockMode           : clockMode,
    timeHours           : solar.timeHours,
    effectiveHours      : solar.effectiveHours,
    timeOffsetHours     : solar.timeOffsetHours,
    timezoneOffsetHours : solar.timezoneOffsetHours,
    dayOfYear           : solar.dayOfYear,
    latitude            : solar.latitude,
    longitude           : solar.longitude,
    elevationDeg        : solar.elevationDeg,
    azimuthDeg          : solar.azimuthDeg,
    dayFactor           : solar.dayFactor,
    twilightFactor      : solar.twilightFactor,
    nightFactor         : solar.nightFactor,
    clockLabel          : solar.clockLabel,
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
  } else {
    skyMesh.visible = false;
    scene.background = new Color(get('color'));
  }

  ctx.emit('world:timeOfDayChanged', store.timeOfDay);
}

export function activate(ctx, { scene, store }) {
  const get = ctx.settings.get;
  const beforeBg = scene.background;

  const skyMesh = new Sky();
  skyMesh.name = 'EnvironmentSkyDome';
  skyMesh.scale.setScalar(get('skyScale'));
  skyMesh.frustumCulled = false;
  skyMesh.userData.excludeFromHierarchy = true;
  skyMesh.userData.isEnvironment = true;
  skyMesh.userData.isSky = true;
  scene.add(skyMesh);

  const state = {
    scene,
    store,
    skyMesh,
    beforeBg,
    visible      : Boolean(get('visible') ?? true),
    timeHours    : wrapHours(get('timeHours')),
    realtimeWait : 0,
    sunDir       : new Vector3(),
  };
  activeState = state;

  applySky(ctx, state);

  ctx.settings.onChange((val, key) => {
    if (key === 'visible') state.visible = Boolean(val);
    if (key === 'timeHours') state.timeHours = wrapHours(val);
    if (key === 'skyScale') skyMesh.scale.setScalar(Number(val) || get('skyScale'));
    applySky(ctx, state);
  });

  ctx.on('world:hdriChanged', () => applySky(ctx, state));
  ctx.on('world:setTimeOfDay', (payload = {}) => {
    if (Number.isFinite(payload.timeHours)) {
      state.timeHours = wrapHours(payload.timeHours);
      ctx.settings.set('timeHours', state.timeHours);
    }
    if (Number.isFinite(payload.timeOffsetHours)) ctx.settings.set('timeOffsetHours', payload.timeOffsetHours);
    if (Number.isFinite(payload.timezoneOffsetHours)) ctx.settings.set('timezoneOffsetHours', payload.timezoneOffsetHours);
    if (Number.isFinite(payload.latitude)) ctx.settings.set('latitude', payload.latitude);
    if (Number.isFinite(payload.longitude)) ctx.settings.set('longitude', payload.longitude);
    if (Number.isFinite(payload.dayOfYear)) ctx.settings.set('dayOfYear', payload.dayOfYear);
    if (typeof payload.clockMode === 'string') ctx.settings.set('clockMode', payload.clockMode);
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
    objectDispose(skyMesh);
    if (!store.info?.hdri) scene.background = beforeBg;
  });
}

export function update(ctx, frame) {
  if (!activeState) return;
  const clockMode = ctx.settings.get('clockMode');
  const dt = frame.gameDt ?? 0;
  if (dt <= 0) return;

  if (clockMode === 'simulated') {
    activeState.timeHours = wrapHours(activeState.timeHours + dt * ctx.settings.get('cycleSpeed'));
    applySky(ctx, activeState);
  } else if (clockMode === 'realtime') {
    activeState.realtimeWait += dt;
    if (activeState.realtimeWait >= ctx.settings.get('realtimeSyncSeconds')) {
      activeState.realtimeWait = 0;
      applySky(ctx, activeState);
    }
  }
}
