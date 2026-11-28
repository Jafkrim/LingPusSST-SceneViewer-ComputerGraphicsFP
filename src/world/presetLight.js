import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';

let rectAreaInitialized = false;
const _aimDir = new THREE.Vector3();
const _worldPos = new THREE.Vector3();

export const BASIC_LIGHTS = Object.freeze([
  { id: 'point', label: 'Point Light' },
  { id: 'spot', label: 'Spot Light' },
  { id: 'directional', label: 'Directional Light' },
  { id: 'area', label: 'Area Light' },
]);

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

export function createPresetLight(
  type = 'point',
  { scene = null, color = 0xffffff, intensity = null, name = null } = {}
) {
  let light;
  let defaultName;

  switch (type) {
    case 'directional': {
      light = new THREE.DirectionalLight(color, intensity ?? 2.8);
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.bias = -0.0005;
      light.shadow.normalBias = 0.02;
      light.shadow.radius = 1;
      light.target.name = 'DirectionalLightTarget';
      light.target.userData.excludeFromHierarchy = true;
      if (scene) scene.add(light.target);
      defaultName = 'DirectionalLight';
      break;
    }
    case 'spot': {
      light = new THREE.SpotLight(color, intensity ?? 25, 30, Math.PI / 6, 0.35, 2);
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.bias = -0.0005;
      light.shadow.radius = 2;
      light.target.name = 'SpotLightTarget';
      light.target.userData.excludeFromHierarchy = true;
      if (scene) scene.add(light.target);
      defaultName = 'SpotLight';
      break;
    }
    case 'area': {
      if (!rectAreaInitialized) {
        RectAreaLightUniformsLib.init();
        rectAreaInitialized = true;
      }
      light = new THREE.RectAreaLight(color, intensity ?? 6, 1, 1);
      defaultName = 'AreaLight';
      break;
    }
    case 'point':
    default: {
      light = new THREE.PointLight(color, intensity ?? 15, 25, 2);
      light.castShadow = false;
      light.shadow.mapSize.set(512, 512);
      light.shadow.bias = -0.0005;
      light.shadow.radius = 1;
      defaultName = 'PointLight';
      break;
    }
  }

  // ZXY Euler order ensures X (Pitch), Y (Yaw), and Z (Roll) all affect aim direction
  light.rotation.order = 'ZXY';
  light.name = name || defaultName;
  light.userData.presetCategory = 'BasicLight';
  light.userData.presetType = type;
  light.userData.hideChildrenInHierarchy = true;

  syncLightTransform(light);
  light.onBeforeRender = () => syncLightTransform(light);

  return light;
}
