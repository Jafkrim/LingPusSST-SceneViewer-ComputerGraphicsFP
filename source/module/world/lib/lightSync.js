// Helpers for UE5-style light orientation (YXZ), target aiming, shadow defaults, and property serialization.
import { Matrix4, Quaternion, Vector3 } from 'three';

export const LIGHT_NUMERIC_PROPS = ['distance', 'decay', 'angle', 'penumbra', 'width', 'height'];

const DEFAULT_AIM_LOCAL = [0, 0, -1];
const worldPos    = new Vector3();
const aimDir      = new Vector3();
const worldQuat   = new Quaternion();
const shadowEye   = new Vector3();
const shadowFocus = new Vector3();
const shadowAnchor = {
  matrixWorld : new Matrix4(),
  target      : { matrixWorld: new Matrix4() },
};

export function getAimLocalDirection(type, typesCfg = {}, out = new Vector3()) {
  const v = typesCfg[type]?.aimLocalDirection ?? DEFAULT_AIM_LOCAL;
  return out.fromArray(v).normalize();
}

export function getLightAimDirection(light, out = new Vector3()) {
  light.getWorldQuaternion(worldQuat);
  const local = light.userData?.aimLocal;
  out.set(...(local ?? DEFAULT_AIM_LOCAL));
  if (local?.isVector3) out.copy(local);
  return out.normalize().applyQuaternion(worldQuat).normalize();
}

export function aimTargetAlongForward(light) {
  if (!light?.target) return;
  light.getWorldPosition(worldPos);
  getLightAimDirection(light, aimDir);
  light.target.position.copy(worldPos).add(aimDir);
  light.target.updateMatrixWorld(true);
}

export function installAutoAim(light) {
  const baseUpdate = light.updateMatrixWorld.bind(light);
  light.updateMatrixWorld = (force) => {
    baseUpdate(force);
    aimTargetAlongForward(light);
  };
}

export function makeShadowPositionIndependent(light, shadowFit, fitCfg) {
  const shadow = light?.shadow;
  if (!shadow || !shadowFit) return;
  const baseUpdate = shadow.updateMatrices.bind(shadow);
  shadow.updateMatrices = (sourceLight, ...rest) => {
    getLightAimDirection(sourceLight, aimDir);
    shadowFit.fit(shadow, aimDir, shadowEye, shadowFocus, fitCfg);
    shadowAnchor.matrixWorld.makeTranslation(shadowEye.x, shadowEye.y, shadowEye.z);
    shadowAnchor.target.matrixWorld.makeTranslation(shadowFocus.x, shadowFocus.y, shadowFocus.z);
    baseUpdate(shadowAnchor, ...rest);
  };
}

export function applyShadowDefaults(light, spec = {}) {
  if (!light?.shadow) return;
  if (typeof spec.shadowMapSize === 'number') light.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
  if (typeof spec.shadowBias === 'number') light.shadow.bias = spec.shadowBias;
  if (typeof spec.shadowNormalBias === 'number') light.shadow.normalBias = spec.shadowNormalBias;
  if (typeof spec.shadowRadius === 'number') light.shadow.radius = spec.shadowRadius;
}

export function syncLightTransform(light) {
  if (!light?.isLight) return;
  light.scale.set(1, 1, 1);
  light.updateMatrixWorld(true);
}

export function applyLightProps(light, props = {}) {
  if (!light?.isLight || !props || typeof props !== 'object') return;
  if (props.color !== undefined) light.color?.set?.(props.color);
  if (typeof props.intensity === 'number' && Number.isFinite(props.intensity)) light.intensity = props.intensity;
  for (const key of LIGHT_NUMERIC_PROPS) {
    if (typeof props[key] === 'number' && Number.isFinite(props[key]) && key in light) {
      light[key] = props[key];
    }
  }
  if (typeof props.castShadow === 'boolean' && !light.isRectAreaLight) {
    light.castShadow = props.castShadow;
  }
}

export function serializeLightProps(light) {
  if (!light?.isLight) return null;
  const out = {
    ...(light.color ? { color: `#${light.color.getHexString()}` } : {}),
    intensity  : typeof light.intensity === 'number' ? light.intensity : 1,
    castShadow : Boolean(light.castShadow),
  };
  for (const key of LIGHT_NUMERIC_PROPS) {
    if (typeof light[key] === 'number') out[key] = light[key];
  }
  return out;
}
