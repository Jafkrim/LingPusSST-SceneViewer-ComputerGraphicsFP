// Procedural physical Sky dome + Dynamic Time-of-Day driver (yields automatically when HDRI is active).
import { Color, Vector3 } from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { lerp as numberLerp } from '../../../shared/math/numberLerp.js';
import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { computeSolarState, wrapHours } from '../lib/sunCycle.js';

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

function applySky(ctx, state) {
  const get = ctx.settings.get;
  const { scene, store, skyMesh, beforeBg, sunDir } = state;
  const hasHdri    = Boolean(store.info?.hdri);
  const isPhysical = get('mode') === 'physical';

  const solar = computeSolarState(state.timeHours, get('azimuthDeg'), sunDir);
  store.timeOfDay = {
    timeHours      : solar.timeHours,
    azimuthDeg     : solar.azimuthDeg,
    elevationDeg   : solar.elevationDeg,
    dayFactor      : solar.dayFactor,
    twilightFactor : solar.twilightFactor,
    nightFactor    : solar.nightFactor,
    sunDirection   : { x: sunDir.x, y: sunDir.y, z: sunDir.z },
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
    visible   : Boolean(get('visible') ?? true),
    timeHours : wrapHours(get('timeHours')),
    sunDir    : new Vector3(),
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
  ctx.on('world:setTimeOfDay', ({ timeHours, azimuthDeg } = {}) => {
    if (Number.isFinite(timeHours)) {
      state.timeHours = wrapHours(timeHours);
      ctx.settings.set('timeHours', state.timeHours);
    }
    if (Number.isFinite(azimuthDeg)) ctx.settings.set('azimuthDeg', azimuthDeg);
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
  if (!ctx.settings.get('cycleEnabled')) return;
  const dt = frame.gameDt ?? 0;
  if (dt <= 0) return;
  activeState.timeHours = wrapHours(activeState.timeHours + dt * ctx.settings.get('cycleSpeed'));
  applySky(ctx, activeState);
}
