import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ensureBvhPatched } from '@/utils/bvhSetup.js';

ensureBvhPatched();

export function normalizeGeometryForBatching(sourceGeo) {
  const geo = sourceGeo.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  return geo;
}

export function getMaterialSignature(material) {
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
    mat.side ?? THREE.FrontSide,
    mat.map?.uuid ?? '',
    mat.normalMap?.uuid ?? '',
    mat.roughnessMap?.uuid ?? '',
    mat.metalnessMap?.uuid ?? '',
    mat.emissiveMap?.uuid ?? '',
    mat.aoMap?.uuid ?? '',
  ].join(':');
}

function sliceGeometryGroup(geo, grp) {
  let partGeo = normalizeGeometryForBatching(geo);
  if (grp.count === Infinity) return partGeo;

  if (partGeo.index) {
    const nonIdx = partGeo.toNonIndexed();
    partGeo.dispose();
    partGeo = nonIdx;
  }

  const pos = partGeo.attributes.position;
  const end = Math.min(pos.count, grp.start + grp.count);
  for (const attrName of Object.keys(partGeo.attributes)) {
    const attr = partGeo.attributes[attrName];
    partGeo.setAttribute(
      attrName,
      new THREE.BufferAttribute(
        attr.array.slice(grp.start * attr.itemSize, end * attr.itemSize),
        attr.itemSize,
        attr.normalized
      )
    );
  }
  return partGeo;
}

function mergeBucketGeometries(geometries) {
  // Harmonize attribute keys across merged geometries
  const commonAttrs = new Set(Object.keys(geometries[0].attributes));
  for (let i = 1; i < geometries.length; i += 1) {
    for (const key of commonAttrs) {
      if (!geometries[i].attributes[key]) {
        commonAttrs.delete(key);
      }
    }
  }
  for (const g of geometries) {
    for (const key of Object.keys(g.attributes)) {
      if (!commonAttrs.has(key)) {
        g.deleteAttribute(key);
      }
    }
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
  if (geometries.length > 1) {
    for (const g of geometries) g.dispose();
  }
  return merged;
}

export function extractMergedMaterialBuckets(rootScene) {
  rootScene.updateMatrixWorld(true);
  const invRoot = rootScene.matrixWorld.clone().invert();
  const buckets = new Map();
  let hasUnsupported = false;

  rootScene.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    if (node.isSkinnedMesh || node.isInstancedMesh || node.morphTargetInfluences) {
      hasUnsupported = true;
      return;
    }

    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const groups =
      node.geometry.groups?.length > 0
        ? node.geometry.groups
        : [{ start: 0, count: Infinity, materialIndex: 0 }];

    const relMatrix = new THREE.Matrix4().multiplyMatrices(invRoot, node.matrixWorld);

    for (const grp of groups) {
      const mat = materials[grp.materialIndex ?? 0] ?? materials[0];
      if (!mat) continue;

      const partGeo = sliceGeometryGroup(node.geometry, grp);
      partGeo.applyMatrix4(relMatrix);

      const sig = getMaterialSignature(mat);
      if (!buckets.has(sig)) {
        buckets.set(sig, {
          material: mat,
          castShadow: Boolean(node.castShadow),
          receiveShadow: Boolean(node.receiveShadow),
          geometries: [],
        });
      }
      const bucket = buckets.get(sig);
      bucket.castShadow = bucket.castShadow || Boolean(node.castShadow);
      bucket.receiveShadow = bucket.receiveShadow || Boolean(node.receiveShadow);
      bucket.geometries.push(partGeo);
    }
  });

  if (hasUnsupported || buckets.size === 0) {
    for (const bucket of buckets.values()) {
      for (const g of bucket.geometries) g.dispose();
    }
    return null;
  }

  const compiledParts = [];
  for (const bucket of buckets.values()) {
    const merged = mergeBucketGeometries(bucket.geometries);
    if (!merged) return null;

    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    merged.computeBoundsTree();

    compiledParts.push({
      geometry: merged,
      material: bucket.material,
      castShadow: bucket.castShadow,
      receiveShadow: bucket.receiveShadow,
      vertexCount: merged.attributes.position.count,
      indexCount: merged.index ? merged.index.count : merged.attributes.position.count,
    });
  }

  return compiledParts;
}

export function computeCompiledPartsBounds(compiledParts = []) {
  const box = new THREE.Box3();
  for (const part of compiledParts) {
    if (!part.geometry.boundingBox) {
      part.geometry.computeBoundingBox();
    }
    if (part.geometry.boundingBox) {
      box.union(part.geometry.boundingBox);
    }
  }
  return box.isEmpty() ? null : box;
}
