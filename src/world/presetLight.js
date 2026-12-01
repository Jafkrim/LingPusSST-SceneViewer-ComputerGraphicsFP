import * as THREE from 'three';
import presetSettings from '@/config/presetSettings.json';
import { fitDirectionalShadow } from './directionalShadowFit.js';

const LIGHT_CFG = presetSettings.lights;

/**
 * UE5-style rotation, mapped to three's Y-up axes: Yaw = Y (world up, applied last), Pitch = X, Roll = Z
 * (the aim axis). 'YXZ' composes as R = Ry * Rx * Rz, i.e. yaw turns about the world vertical while pitch
 * and roll stay local, exactly like an Unreal rotator.
 */
export const LIGHT_ROTATION_ORDER = LIGHT_CFG.rotationOrder;
const _worldPos = new THREE.Vector3();
const _aimDir = new THREE.Vector3();
let rectAreaInitialized = false;

async function initRectAreaUniforms() {
  if (rectAreaInitialized) return;
  rectAreaInitialized = true;
  try {
    const { RectAreaLightUniformsLib } = await import(
      'three/addons/lights/RectAreaLightUniformsLib.js'
    );
    RectAreaLightUniformsLib.init();
  } catch {
    rectAreaInitialized = false;
  }
}

const _worldQuat = new THREE.Quaternion();
const _shadowEye = new THREE.Vector3();
const _shadowFocus = new THREE.Vector3();
const _shadowAnchor = {
  matrixWorld: new THREE.Matrix4(),
  target: { matrixWorld: new THREE.Matrix4() },
};
const DEFAULT_AIM_LOCAL = Object.freeze([0, 0, -1]);

/** Local-space ray direction of a light type (config-driven; any non-degenerate vector, so all 3 rotation axes steer it). */
export function getAimLocalDirection(type, out = new THREE.Vector3()) {
  const v = LIGHT_CFG.types[type]?.aimLocalDirection ?? DEFAULT_AIM_LOCAL;
  return out.fromArray(v).normalize();
}

/** Writes the light's world-space ray direction into `out`; depends on rotation only. */
export function getLightAimDirection(light, out = new THREE.Vector3()) {
  light.getWorldQuaternion(_worldQuat);
  return out.copy(light.userData.aimLocal ?? getAimLocalDirection('')).applyQuaternion(_worldQuat).normalize();
}

/** Aims `light.target` one unit ahead of the light along its ray, so direction depends on rotation only. */
function aimTargetAlongForward(light) {
  if (!light.target) return;
  light.getWorldPosition(_worldPos);
  getLightAimDirection(light, _aimDir);
  light.target.position.copy(_worldPos).add(_aimDir);
  light.target.updateMatrixWorld(true);
}

/**
 * A directional light is infinitely far away: only its rotation may influence the scene. The ray
 * direction is already position-free (see `aimTargetAlongForward`); this makes the shadow frustum
 * position-free too by fitting it to the scene bounds along the ray (see `fitDirectionalShadow`).
 */
function makeShadowPositionIndependent(light) {
  const shadow = light.shadow;
  if (!shadow) return;
  const baseUpdateMatrices = shadow.updateMatrices.bind(shadow);

  shadow.updateMatrices = (sourceLight, ...rest) => {
    getLightAimDirection(sourceLight, _aimDir);
    fitDirectionalShadow(shadow, _aimDir, _shadowEye, _shadowFocus);
    _shadowAnchor.matrixWorld.makeTranslation(_shadowEye.x, _shadowEye.y, _shadowEye.z);
    _shadowAnchor.target.matrixWorld.makeTranslation(_shadowFocus.x, _shadowFocus.y, _shadowFocus.z);
    baseUpdateMatrices(_shadowAnchor, ...rest);
  };
}

/** Keeps the aim target glued to the light whenever its matrices update (gizmo, inspector, parent moves). */
function installAutoAim(light) {
  const baseUpdateMatrixWorld = light.updateMatrixWorld.bind(light);
  light.updateMatrixWorld = (force) => {
    baseUpdateMatrixWorld(force);
    aimTargetAlongForward(light);
  };
}

export function syncLightTransform(light) {
  if (!light?.isLight) return;

  // Lights cannot be scaled in UE5 / Blender
  light.scale.set(1, 1, 1);
  light.updateMatrixWorld(true);
}

function applyShadowDefaults(light, spec) {
  if (!light.shadow) return;
  if (typeof spec.shadowMapSize === 'number') {
    light.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
  }
  if (typeof spec.shadowBias === 'number') light.shadow.bias = spec.shadowBias;
  if (typeof spec.shadowNormalBias === 'number') light.shadow.normalBias = spec.shadowNormalBias;
  if (typeof spec.shadowRadius === 'number') light.shadow.radius = spec.shadowRadius;
}

export function createPresetLight(
  type = 'point',
  { scene = null, color = LIGHT_CFG.defaultColor, intensity = null, name = null } = {}
) {
  const specs = LIGHT_CFG.types;
  const spec = specs[type] ?? specs.point;
  const resolvedColor = color ?? LIGHT_CFG.defaultColor;
  const resolvedIntensity = intensity ?? spec.intensity;

  let light;
  switch (type) {
    case 'directional': {
      light = new THREE.DirectionalLight(resolvedColor, resolvedIntensity);
      light.userData.aimLocal = getAimLocalDirection(type);
      light.castShadow = Boolean(spec.castShadow);
      applyShadowDefaults(light, spec);
      light.target.name = spec.targetName;
      light.target.userData.excludeFromHierarchy = true;
      if (scene) scene.add(light.target);
      makeShadowPositionIndependent(light);
      installAutoAim(light);
      break;
    }
    case 'spot': {
      light = new THREE.SpotLight(
        resolvedColor,
        resolvedIntensity,
        spec.distance,
        spec.angleRad,
        spec.penumbra,
        spec.decay
      );
      light.userData.aimLocal = getAimLocalDirection(type);
      light.castShadow = Boolean(spec.castShadow);
      applyShadowDefaults(light, spec);
      light.target.name = spec.targetName;
      light.target.userData.excludeFromHierarchy = true;
      if (scene) scene.add(light.target);
      installAutoAim(light);
      break;
    }
    case 'area': {
      initRectAreaUniforms();
      light = new THREE.RectAreaLight(resolvedColor, resolvedIntensity, spec.width, spec.height);
      break;
    }
    case 'point':
    default: {
      light = new THREE.PointLight(resolvedColor, resolvedIntensity, spec.distance, spec.decay);
      light.castShadow = Boolean(spec.castShadow);
      applyShadowDefaults(light, spec);
      break;
    }
  }

  // UE5-style order (see LIGHT_ROTATION_ORDER): Yaw about world up, then local Pitch and Roll
  light.rotation.order = LIGHT_ROTATION_ORDER;
  light.name = name || spec.defaultName;
  light.userData.presetCategory = 'BasicLight';
  light.userData.presetType = type;
  light.userData.hideChildrenInHierarchy = true;

  syncLightTransform(light);

  return light;
}
