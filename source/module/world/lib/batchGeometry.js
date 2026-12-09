// Compiles static glTF meshes into per-material merged BufferGeometries with BVHs for BatchedMesh rendering.
import { Box3, BufferAttribute, FrontSide, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';

function normalizeGeometry(source) {
  const geo = source.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  return geo;
}

function materialSignature(material) {
  const mat = Array.isArray(material) ? material[0] : material;
  if (!mat) return 'default';
  return [
    mat.type,
    mat.color ? mat.color.getHexString() : '',
    mat.emissive ? mat.emissive.getHexString() : '',
    mat.roughness ?? '',
    mat.metalness ?? '',
    mat.opacity ?? 1,
    mat.transparent ? '1' : '0',
    mat.alphaTest ?? 0,
    mat.side ?? FrontSide,
    mat.map?.uuid ?? '',
    mat.normalMap?.uuid ?? '',
    mat.roughnessMap?.uuid ?? '',
    mat.metalnessMap?.uuid ?? '',
    mat.emissiveMap?.uuid ?? '',
    mat.aoMap?.uuid ?? '',
  ].join(':');
}

function sliceGeometryGroup(geo, grp) {
  let partGeo = normalizeGeometry(geo);
  if (grp.count === Infinity) return partGeo;

  if (partGeo.index) {
    const nonIdx = partGeo.toNonIndexed();
    partGeo.dispose();
    partGeo = nonIdx;
  }
  const end = Math.min(partGeo.attributes.position.count, grp.start + grp.count);
  for (const attrName of Object.keys(partGeo.attributes)) {
    const attr = partGeo.attributes[attrName];
    partGeo.setAttribute(
      attrName,
      new BufferAttribute(attr.array.slice(grp.start * attr.itemSize, end * attr.itemSize), attr.itemSize, attr.normalized)
    );
  }
  return partGeo;
}

function mergeBucketGeometries(geometries) {
  const common = new Set(Object.keys(geometries[0].attributes));
  for (let i = 1; i < geometries.length; i += 1) {
    for (const key of common) if (!geometries[i].attributes[key]) common.delete(key);
  }
  for (const g of geometries) {
    for (const key of Object.keys(g.attributes)) if (!common.has(key)) g.deleteAttribute(key);
  }

  const anyIndexed = geometries.some((g) => Boolean(g.index));
  const allIndexed = geometries.every((g) => Boolean(g.index));
  if (anyIndexed && !allIndexed) {
    for (let i = 0; i < geometries.length; i += 1) {
      if (geometries[i].index) {
        const nonIdx = geometries[i].toNonIndexed();
        geometries[i].dispose();
        geometries[i] = nonIdx;
      }
    }
  }
  const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
  if (geometries.length > 1) for (const g of geometries) g.dispose();
  return merged;
}

export function extractMergedMaterialBuckets(rootScene) {
  rootScene.updateMatrixWorld(true);
  const invRoot = rootScene.matrixWorld.clone().invert();
  const buckets = new Map();
  let unsupported = false;

  rootScene.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    if (node.isSkinnedMesh || node.isInstancedMesh || node.morphTargetInfluences) {
      unsupported = true;
      return;
    }
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const groups    = node.geometry.groups?.length > 0 ? node.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    const relMatrix = new Matrix4().multiplyMatrices(invRoot, node.matrixWorld);

    for (const grp of groups) {
      const mat = materials[grp.materialIndex ?? 0] ?? materials[0];
      if (!mat) continue;
      const partGeo = sliceGeometryGroup(node.geometry, grp);
      partGeo.applyMatrix4(relMatrix);

      const sig = materialSignature(mat);
      if (!buckets.has(sig)) {
        buckets.set(sig, { material: mat, castShadow: Boolean(node.castShadow), receiveShadow: Boolean(node.receiveShadow), geometries: [] });
      }
      const bucket = buckets.get(sig);
      bucket.castShadow    = bucket.castShadow || Boolean(node.castShadow);
      bucket.receiveShadow = bucket.receiveShadow || Boolean(node.receiveShadow);
      bucket.geometries.push(partGeo);
    }
  });

  if (unsupported || buckets.size === 0) {
    for (const b of buckets.values()) for (const g of b.geometries) g.dispose();
    return null;
  }

  const parts = [];
  for (const bucket of buckets.values()) {
    const merged = mergeBucketGeometries(bucket.geometries);
    if (!merged) return null;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    merged.boundsTree = new MeshBVH(merged);
    parts.push({
      geometry      : merged,
      material      : bucket.material,
      castShadow    : bucket.castShadow,
      receiveShadow : bucket.receiveShadow,
      vertexCount   : merged.attributes.position.count,
      indexCount    : merged.index ? merged.index.count : merged.attributes.position.count,
    });
  }
  return parts;
}

export function computeCompiledPartsBounds(parts = []) {
  const box = new Box3();
  for (const part of parts) {
    if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
    if (part.geometry.boundingBox) box.union(part.geometry.boundingBox);
  }
  return box.isEmpty() ? null : box;
}
