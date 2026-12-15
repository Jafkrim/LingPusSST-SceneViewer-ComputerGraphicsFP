// Fits an orthographic directional shadow frustum around the scene bounds along aimDir,
// keeping shadows position-independent (only light rotation matters).
import { Box3, Matrix4, Sphere, Vector3 } from 'three';
import { numberClamp } from '../../../shared/math/numberClamp.js';

const box     = new Box3();
const sphere  = new Sphere();
const lookMat = new Matrix4();
const right   = new Vector3();
const up      = new Vector3();
const zero    = new Vector3();
const worldUp = new Vector3(0, 1, 0);

const defaultCfg = {
  fallbackRadius : 50,
  minRadius      : 10,
  maxRadius      : 200,
  padding        : 1.1,
  depthMargin    : 1.0,
  near           : 0.1,
  texelSnap      : true,
};

export function shadowFitCreate({ provider = null, fallbackRadius = defaultCfg.fallbackRadius } = {}) {
  let dirty = true;
  const cache = { center: new Vector3(), radius: fallbackRadius };

  function refresh(fitCfg = defaultCfg) {
    dirty = false;
    const root = typeof provider === 'function' ? provider() : null;
    box.makeEmpty();
    if (root) box.setFromObject(root);
    if (box.isEmpty()) {
      cache.center.set(0, 0, 0);
      cache.radius = fitCfg.fallbackRadius ?? defaultCfg.fallbackRadius;
      return;
    }
    box.getBoundingSphere(sphere);
    cache.center.copy(sphere.center);
    cache.radius = numberClamp(
      sphere.radius * (fitCfg.padding ?? defaultCfg.padding),
      fitCfg.minRadius ?? defaultCfg.minRadius,
      fitCfg.maxRadius ?? defaultCfg.maxRadius
    );
  }

  return {
    markDirty() { dirty = true; },
    fit(shadow, aimDir, outEye, outFocus, fitCfg = defaultCfg) {
      if (dirty) refresh(fitCfg);
      const r    = cache.radius;
      const cam  = shadow.camera;
      const margin = fitCfg.depthMargin ?? defaultCfg.depthMargin;
      const dist = r + margin;

      outFocus.copy(cache.center);
      if (fitCfg.texelSnap ?? defaultCfg.texelSnap) {
        lookMat.lookAt(zero, aimDir, worldUp);
        right.setFromMatrixColumn(lookMat, 0);
        up.setFromMatrixColumn(lookMat, 1);
        const texel = (2 * r) / Math.max(1, shadow.mapSize.x);
        const sx = Math.round(outFocus.dot(right) / texel) * texel - outFocus.dot(right);
        const sy = Math.round(outFocus.dot(up) / texel) * texel - outFocus.dot(up);
        outFocus.addScaledVector(right, sx).addScaledVector(up, sy);
      }
      outEye.copy(outFocus).addScaledVector(aimDir, -dist);

      cam.left   = -r;
      cam.right  = r;
      cam.top    = r;
      cam.bottom = -r;
      cam.near   = fitCfg.near ?? defaultCfg.near;
      cam.far    = dist + r + margin;
      cam.updateProjectionMatrix();
    },
  };
}
