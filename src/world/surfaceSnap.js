import * as THREE from 'three';

/**
 * Shared surface-snapping helpers used by PlacementTool (asset drag & drop) and
 * TransformTool (gizmo move). Pure functions: no scene or UI state is kept here.
 */

/** Nearest vertex of the hit triangle (world space) within `radius`, or null. */
export function findNearestTriangleVertex(hit, radius) {
  const geo = hit?.object?.geometry;
  const face = hit?.face;
  if (!geo || !face || !geo.attributes?.position) return null;

  const posAttr = geo.attributes.position;
  const worldMat = new THREE.Matrix4().copy(hit.object.matrixWorld);

  if (hit.object.isBatchedMesh && hit.batchId !== undefined && hit.batchId !== null) {
    const instanceMat = new THREE.Matrix4();
    hit.object.getMatrixAt(hit.batchId, instanceMat);
    worldMat.multiply(instanceMat);
  }

  let best = null;
  let bestDistSq = radius * radius;
  const vtx = new THREE.Vector3();
  for (const idx of [face.a, face.b, face.c]) {
    if (idx === undefined || idx < 0 || idx >= posAttr.count) continue;
    vtx.fromBufferAttribute(posAttr, idx).applyMatrix4(worldMat);
    const distSq = vtx.distanceToSquared(hit.point);
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      best = vtx.clone();
    }
  }
  return best;
}

/** True when the raycast hit belongs to one of `entities` (plain meshes or batched proxies). */
export function isHitOnEntities(hit, entities, batchPool = null) {
  if (!hit?.object || !entities?.length) return false;

  if (hit.object.isBatchedMesh && batchPool) {
    const proxy = batchPool.resolveEntityFromHit(hit.object, hit.batchId);
    return Boolean(proxy && entities.includes(proxy));
  }

  let curr = hit.object;
  while (curr) {
    if (entities.includes(curr)) return true;
    curr = curr.parent;
  }
  return false;
}

/** Distance (>= 0) from `originY` down to the lowest point of the given objects. */
export function computeBottomOffsetY(objects, originY, batchPool = null) {
  const box = new THREE.Box3();
  const tmp = new THREE.Vector3();
  let minY = Infinity;

  for (const obj of objects) {
    if (!obj) continue;
    if (obj.isLight) {
      minY = Math.min(minY, obj.getWorldPosition(tmp).y);
      continue;
    }

    const entityId = obj.userData?.entityId;
    if (obj.userData?.isBatchedProxy && entityId && batchPool) {
      const local = batchPool.getProxyLocalBounds(entityId);
      if (local && !local.isEmpty()) {
        obj.updateWorldMatrix(true, false);
        box.copy(local).applyMatrix4(obj.matrixWorld);
        minY = Math.min(minY, box.min.y);
        continue;
      }
    }

    box.setFromObject(obj);
    if (!box.isEmpty() && Number.isFinite(box.min.y)) minY = Math.min(minY, box.min.y);
  }

  return Number.isFinite(minY) ? Math.max(0, originY - minY) : 0;
}

/**
 * Casts the raycaster's current ray against `roots` and returns the first surface point that
 * is not on an ignored entity or viewport guide (optionally snapped to the nearest vertex and
 * lifted by `bottomOffsetY`). Returns null when no object is hit.
 */
export function findSurfaceSnapPoint({
  raycaster,
  roots,
  ignoreEntities = [],
  batchPool = null,
  snapToVertex = true,
  vertexRadius = 0.45,
  bottomOffsetY = 0,
  firstHitOnly = false,
}) {
  if (!raycaster || !roots?.length) return null;

  const prevFirstHit = raycaster.firstHitOnly;
  raycaster.firstHitOnly = firstHitOnly;
  const hits = raycaster.intersectObjects(roots, true);
  raycaster.firstHitOnly = prevFirstHit;

  for (const hit of hits) {
    const ud = hit.object?.userData ?? {};
    if (ud.isViewportGuide || ud.excludeFromHierarchy || ud.gizmoHandle) continue;
    if (isHitOnEntities(hit, ignoreEntities, batchPool)) continue;

    let point = hit.point.clone();
    if (snapToVertex) {
      const vertex = findNearestTriangleVertex(hit, vertexRadius);
      if (vertex) point = vertex;
    }
    point.y += bottomOffsetY;
    return point;
  }
  return null;
}
