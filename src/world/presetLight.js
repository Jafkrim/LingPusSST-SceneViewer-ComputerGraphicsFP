import * as THREE from 'three';
import presetSettings from '@/config/presetSettings.json';

const LIGHT_CFG = presetSettings.lights;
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

export function syncLightTransform(light) {
  if (!light?.isLight) return;

  // Lights cannot be scaled in UE5 / Blender
  light.scale.set(1, 1, 1);

  if (light.isDirectionalLight) {
    // Directional light ray direction depends strictly on rotation, never position
    light.position.set(0, 0, 0);
    light.updateMatrixWorld(true);
    if (light.target) {
      _aimDir.set(0, 0, -1).applyQuaternion(light.quaternion).normalize();
      light.target.position.copy(_aimDir);
      light.target.updateMatrixWorld(true);
    }
  } else if (light.isSpotLight) {
    light.updateMatrixWorld(true);
    if (light.target) {
      light.getWorldPosition(_worldPos);
      _aimDir.set(0, 0, -1).applyQuaternion(light.quaternion).normalize();
      light.target.position.copy(_worldPos).add(_aimDir);
      light.target.updateMatrixWorld(true);
    }
  }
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
      light.castShadow = Boolean(spec.castShadow);
      applyShadowDefaults(light, spec);
      light.target.name = spec.targetName;
      light.target.userData.excludeFromHierarchy = true;
      if (scene) scene.add(light.target);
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
      light.castShadow = Boolean(spec.castShadow);
      applyShadowDefaults(light, spec);
      light.target.name = spec.targetName;
      light.target.userData.excludeFromHierarchy = true;
      if (scene) scene.add(light.target);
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

  // ZXY Euler order ensures X (Pitch), Y (Yaw), and Z (Roll) all affect aim direction
  light.rotation.order = LIGHT_CFG.rotationOrder;
  light.name = name || spec.defaultName;
  light.userData.presetCategory = 'BasicLight';
  light.userData.presetType = type;
  light.userData.hideChildrenInHierarchy = true;

  syncLightTransform(light);
  light.onBeforeRender = () => syncLightTransform(light);

  return light;
}
