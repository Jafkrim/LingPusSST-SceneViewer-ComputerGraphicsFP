import * as THREE from 'three';
import presetSettings from '@/config/presetSettings.json';

const FIT_CFG = presetSettings.lights.types.directional.shadowFit;
const DIRTY_EVENTS = ['scene:changed', 'scene:entityAdded', 'scene:entityRemoved'];

const _box = new THREE.Box3();
const _sphere = new THREE.Sphere();
const _lookMat = new THREE.Matrix4();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _zero = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);

let boundsProvider = null;
let dirty = true;
const cache = { center: new THREE.Vector3(), radius: FIT_CFG.fallbackRadius };

/**
 * Registers the object whose world bounds the directional shadow frustum must cover and keeps the
 * cached bounds fresh from scene events. Returns an unsubscribe function.
 */
export function bindShadowFit({ eventBus, provider }) {
  boundsProvider = typeof provider === 'function' ? provider : null;
  dirty = true;
  const unsubs = DIRTY_EVENTS.map((evt) => eventBus.on(evt, () => (dirty = true)));
  return () => {
    unsubs.forEach((u) => u?.());
    boundsProvider = null;
  };
}

function refreshBounds() {
  dirty = false;
  const root = boundsProvider?.();
  _box.makeEmpty();
  if (root) _box.setFromObject(root);
  if (_box.isEmpty()) {
    cache.center.set(0, 0, 0);
    cache.radius = FIT_CFG.fallbackRadius;
    return;
  }
  _box.getBoundingSphere(_sphere);
  cache.center.copy(_sphere.center);
  cache.radius = THREE.MathUtils.clamp(
    _sphere.radius * FIT_CFG.padding,
    FIT_CFG.minRadius,
    FIT_CFG.maxRadius
  );
}

/**
 * Fits an orthographic shadow camera around the scene along `aimDir` (unit ray direction). Position
 * independent: only the light's rotation and the scene bounds matter, like a real sun.
 * Fills `outEye`/`outFocus` with the world points the shadow camera must be placed at / look toward.
 */
export function fitDirectionalShadow(shadow, aimDir, outEye, outFocus) {
  if (dirty) refreshBounds();
  const r = cache.radius;
  const cam = shadow.camera;
  const dist = r + FIT_CFG.depthMargin;

  outFocus.copy(cache.center);
  if (FIT_CFG.texelSnap) {
    // Snap the focus to whole shadow-map texels in light space so shadows don't shimmer on movement.
    _lookMat.lookAt(_zero, aimDir, _worldUp);
    _right.setFromMatrixColumn(_lookMat, 0);
    _up.setFromMatrixColumn(_lookMat, 1);
    const texel = (2 * r) / Math.max(1, shadow.mapSize.x);
    const sx = Math.round(outFocus.dot(_right) / texel) * texel - outFocus.dot(_right);
    const sy = Math.round(outFocus.dot(_up) / texel) * texel - outFocus.dot(_up);
    outFocus.addScaledVector(_right, sx).addScaledVector(_up, sy);
  }
  outEye.copy(outFocus).addScaledVector(aimDir, -dist);

  cam.left = -r;
  cam.right = r;
  cam.top = r;
  cam.bottom = -r;
  cam.near = FIT_CFG.near;
  cam.far = dist + r + FIT_CFG.depthMargin;
  cam.updateProjectionMatrix();
}
