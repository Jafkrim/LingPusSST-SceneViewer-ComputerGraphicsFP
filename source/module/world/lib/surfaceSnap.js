// Pure surface-snapping helpers used when dragging assets or placing entities onto scene surfaces.
import { Box3, Matrix4, Vector3 } from 'three';

const tmpWorldMat = new Matrix4();
const tmpInstMat  = new Matrix4();
const tmpVtx      = new Vector3();
const tmpBox      = new Box3();
const tmpPos      = new Vector3();

export function findNearestTriangleVertex(hit, radius) {
  const geo  = hit?.object?.geometry;
  const face = hit?.face;
  if (!geo || !face || !geo.attributes?.position) return null;

  const posAttr = geo.attributes.position;
  tmpWorldMat.copy(hit.object.matrixWorld);
  if (hit.object.isBatchedMesh && hit.batchId != null) {
    hit.object.getMatrixAt(hit.batchId, tmpInstMat);
    tmpWorldMat.multiply(tmpInstMat);
  }

  let best = null;
  let bestDistSq = radius * radius;
  for (const idx of [face.a, face.b, face.c]) {
    if (idx === undefined || idx < 0 || idx >= posAttr.count) continue;
    tmpVtx.fromBufferAttribute(posAttr, idx).applyMatrix4(tmpWorldMat);
    const distSq = tmpVtx.distanceToSquared(hit.point);
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      best = tmpVtx.clone();
    }
  }
  return best;
}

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

export function computeBottomOffsetY(objects, originY, batchPool = null) {
  let minY = Infinity;
  for (const obj of objects) {
    if (!obj) continue;
    if (obj.isLight) {
      minY = Math.min(minY, obj.getWorldPosition(tmpPos).y);
      continue;
    }
    const entityId = obj.userData?.entityId;
    if (obj.userData?.isBatchedProxy && entityId && batchPool) {
      const local = batchPool.getProxyLocalBounds(entityId);
      if (local && !local.isEmpty()) {
        obj.updateWorldMatrix(true, false);
        tmpBox.copy(local).applyMatrix4(obj.matrixWorld);
        minY = Math.min(minY, tmpBox.min.y);
        continue;
      }
    }
    tmpBox.setFromObject(obj);
    if (!tmpBox.isEmpty() && Number.isFinite(tmpBox.min.y)) minY = Math.min(minY, tmpBox.min.y);
  }
  return Number.isFinite(minY) ? Math.max(0, originY - minY) : 0;
}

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
