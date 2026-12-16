// Lightweight Surface-Cache Global Illumination solver: samples static scene surfels and evaluates SH bounce irradiance.
import { Color, Matrix3, SphericalHarmonics3, Vector3 } from 'three';

const tmpV0     = new Vector3();
const tmpV1     = new Vector3();
const tmpV2     = new Vector3();
const tmpE1     = new Vector3();
const tmpE2     = new Vector3();
const tmpNorm   = new Vector3();
const tmpPos    = new Vector3();
const tmpSunDir = new Vector3();
const tmpMat3   = new Matrix3();
const tmpRad    = new Color();
const tmpHemi   = new Color();
const tmpSunCol = new Color();
const tmpSkyCol = new Color();
const tmpGndCol = new Color();

function shouldSkipObject(obj) {
  for (let n = obj; n; n = n.parent) {
    if (n.userData?.isSky || n.userData?.isViewportGuide || n.userData?.isGizmo || n.userData?.isCameraHelper) return true;
  }
  return false;
}

// roots: Object3D roots whose visible meshes are sampled.
// extraSources: [{ geometry, matrixWorld, material }] for geometry that is not a regular mesh in the scene graph
//               (instances of the BatchedMesh pool: glTF models are drawn that way, so roots alone never see them).
export function buildSurfaceCache(roots, maxSamples = 256, fallbackAlbedo = null, extraSources = []) {
  const sources = [];
  for (const root of roots) {
    if (!root) continue;
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.visible || obj.isBatchedMesh || shouldSkipObject(obj)) return;
      const geo = obj.geometry;
      const pos = geo?.attributes?.position;
      if (!pos || pos.count < 3) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (mat?.transparent && (mat.opacity ?? 1) < 0.5) return;
      obj.updateWorldMatrix(true, false);
      sources.push({ geometry: geo, matrixWorld: obj.matrixWorld, material: mat });
    });
  }
  for (const extra of extraSources) {
    const pos = extra?.geometry?.attributes?.position;
    if (!pos || pos.count < 3 || !extra.matrixWorld) continue;
    const mat = Array.isArray(extra.material) ? extra.material[0] : extra.material;
    if (mat?.transparent && (mat.opacity ?? 1) < 0.5) continue;
    sources.push({ geometry: extra.geometry, matrixWorld: extra.matrixWorld, material: mat });
  }

  if (!sources.length) return [];

  const budget  = Math.max(8, Math.min(2048, Math.round(maxSamples)));
  const perMesh = Math.max(1, Math.floor(budget / sources.length));
  const surfels = [];
  const defaultColor = fallbackAlbedo ? new Color(fallbackAlbedo) : new Color(0.5, 0.5, 0.5);

  for (const source of sources) {
    if (surfels.length >= budget) break;
    tmpMat3.getNormalMatrix(source.matrixWorld);

    const geo      = source.geometry;
    const pos      = geo.attributes.position;
    const idx      = geo.index;
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    if (triCount <= 0) continue;

    const mat    = source.material;
    const albedo = mat?.color ? mat.color.clone() : defaultColor.clone();
    const take   = Math.min(triCount, perMesh, budget - surfels.length);
    const stride = Math.max(1, Math.floor(triCount / take));

    for (let t = 0; t < triCount && surfels.length < budget; t += stride) {
      const i0 = idx ? idx.getX(t * 3)     : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

      tmpV0.fromBufferAttribute(pos, i0).applyMatrix4(source.matrixWorld);
      tmpV1.fromBufferAttribute(pos, i1).applyMatrix4(source.matrixWorld);
      tmpV2.fromBufferAttribute(pos, i2).applyMatrix4(source.matrixWorld);

      tmpE1.subVectors(tmpV1, tmpV0);
      tmpE2.subVectors(tmpV2, tmpV0);
      tmpNorm.crossVectors(tmpE1, tmpE2);
      const area = tmpNorm.length() * 0.5;
      if (area <= 1e-6) continue;
      tmpNorm.normalize();

      tmpPos.copy(tmpV0).add(tmpV1).add(tmpV2).multiplyScalar(1 / 3);

      surfels.push({
        position : tmpPos.clone(),
        normal   : tmpNorm.clone(),
        albedo,
        weight   : Math.min(25, Math.max(0.05, Math.sqrt(area))),
      });
    }
  }

  return surfels;
}

export function evaluateSurfaceCacheSH(surfels, lighting, outSH = new SphericalHarmonics3()) {
  outSH.zero();
  if (!surfels || surfels.length === 0) return outSH;

  const {
    sunDirection    = { x: 0.4, y: 0.8, z: 0.4 },
    sunColor        = null,
    sunIntensity    = 1.35,
    skyColor        = null,
    groundColor     = null,
    hemiIntensity   = 0.32,
    bounceIntensity = 0.45,
    sunBounceWeight = 1.0,
    skyBounceWeight = 0.65,
  } = lighting ?? {};

  tmpSunDir.set(sunDirection.x, sunDirection.y, sunDirection.z).normalize();
  if (sunColor) tmpSunCol.set(sunColor);
  else tmpSunCol.setRGB(1, 0.96, 0.9);
  if (skyColor) tmpSkyCol.set(skyColor);
  else tmpSkyCol.setRGB(0.74, 0.83, 0.94);
  if (groundColor) tmpGndCol.set(groundColor);
  else tmpGndCol.setRGB(0.35, 0.34, 0.28);

  const shCoeffs = outSH.coefficients;
  let totalWeight = 0;

  for (let i = 0; i < surfels.length; i += 1) {
    const s = surfels[i];
    const n = s.normal;
    const ndotl = Math.max(0, n.dot(tmpSunDir));

    const skyMix = n.y * 0.5 + 0.5;
    tmpHemi.copy(tmpGndCol).lerp(tmpSkyCol, skyMix);

    tmpRad.setRGB(
      (tmpSunCol.r * sunIntensity * ndotl * sunBounceWeight + tmpHemi.r * hemiIntensity * skyBounceWeight) * s.albedo.r,
      (tmpSunCol.g * sunIntensity * ndotl * sunBounceWeight + tmpHemi.g * hemiIntensity * skyBounceWeight) * s.albedo.g,
      (tmpSunCol.b * sunIntensity * ndotl * sunBounceWeight + tmpHemi.b * hemiIntensity * skyBounceWeight) * s.albedo.b,
    );

    const w = s.weight;
    totalWeight += w;

    const x = n.x;
    const y = n.y;
    const z = n.z;

    const b0 = 0.886227 * w;
    const b1 = 1.023326 * y * w;
    const b2 = 1.023326 * z * w;
    const b3 = 1.023326 * x * w;
    const b4 = 0.858086 * x * y * w;
    const b5 = 0.858086 * y * z * w;
    const b6 = 0.247708 * (3 * z * z - 1) * w;
    const b7 = 0.858086 * x * z * w;
    const b8 = 0.429043 * (x * x - y * y) * w;

    shCoeffs[0].x += tmpRad.r * b0; shCoeffs[0].y += tmpRad.g * b0; shCoeffs[0].z += tmpRad.b * b0;
    shCoeffs[1].x += tmpRad.r * b1; shCoeffs[1].y += tmpRad.g * b1; shCoeffs[1].z += tmpRad.b * b1;
    shCoeffs[2].x += tmpRad.r * b2; shCoeffs[2].y += tmpRad.g * b2; shCoeffs[2].z += tmpRad.b * b2;
    shCoeffs[3].x += tmpRad.r * b3; shCoeffs[3].y += tmpRad.g * b3; shCoeffs[3].z += tmpRad.b * b3;
    shCoeffs[4].x += tmpRad.r * b4; shCoeffs[4].y += tmpRad.g * b4; shCoeffs[4].z += tmpRad.b * b4;
    shCoeffs[5].x += tmpRad.r * b5; shCoeffs[5].y += tmpRad.g * b5; shCoeffs[5].z += tmpRad.b * b5;
    shCoeffs[6].x += tmpRad.r * b6; shCoeffs[6].y += tmpRad.g * b6; shCoeffs[6].z += tmpRad.b * b6;
    shCoeffs[7].x += tmpRad.r * b7; shCoeffs[7].y += tmpRad.g * b7; shCoeffs[7].z += tmpRad.b * b7;
    shCoeffs[8].x += tmpRad.r * b8; shCoeffs[8].y += tmpRad.g * b8; shCoeffs[8].z += tmpRad.b * b8;
  }

  if (totalWeight > 0) {
    outSH.scale(bounceIntensity / totalWeight);
  }
  return outSH;
}
