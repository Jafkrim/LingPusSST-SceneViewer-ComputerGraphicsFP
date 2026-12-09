// Raycasts scene meshes, batched models, and lights inside WorldEntities / LightingRig to pick an entity id.
import { Raycaster, Vector2, Vector3 } from 'three';

const raycaster = new Raycaster();
const ndc       = new Vector2();
const lightPos  = new Vector3();

function resolveEntityId(hitObj, batchId, world) {
  if (!hitObj) return null;
  if (hitObj.isBatchedMesh) {
    const proxy = world.batchPool?.()?.resolveEntityFromHit(hitObj, batchId);
    return proxy?.userData?.entityId ?? null;
  }
  let curr = hitObj;
  while (curr && curr !== world.scene) {
    if (curr.userData?.isViewportGuide || curr.userData?.excludeFromHierarchy) return null;
    if (curr.userData?.entityId) return curr.userData.entityId;
    curr = curr.parent;
  }
  return null;
}

export function pickEntityAtNdc(world, camera, ndcX, ndcY, { lightPickRadius = 0.45 } = {}) {
  if (!world || !camera) return null;
  ndc.set(ndcX, ndcY);
  raycaster.setFromCamera(ndc, camera);

  const roots = [];
  const batch = world.batchPool?.();
  if (batch?.batchRoot) roots.push(batch.batchRoot);
  const wRoots = world.roots?.();
  if (wRoots?.entities) roots.push(wRoots.entities);

  let bestDist = Infinity;
  let bestId   = null;

  const hits = raycaster.intersectObjects(roots, true);
  for (const hit of hits) {
    const id = resolveEntityId(hit.object, hit.batchId, world);
    if (id && hit.distance < bestDist) {
      bestDist = hit.distance;
      bestId   = id;
      break;
    }
  }

  // Also test clickable distance to scene lights in LightingRig
  const maxDistSq = lightPickRadius * lightPickRadius;
  for (const child of wRoots?.lighting?.children ?? []) {
    if (!child.visible || !child.userData?.entityId) continue;
    child.getWorldPosition(lightPos);
    const camDist = raycaster.ray.origin.distanceTo(lightPos);
    if (camDist >= bestDist) continue;
    const hitScale = Math.max(0.25, camDist * 0.035);
    const radiusSq = Math.max(maxDistSq, hitScale * hitScale);
    if (raycaster.ray.distanceSqToPoint(lightPos) <= radiusSq) {
      bestDist = camDist;
      bestId   = child.userData.entityId;
    }
  }

  return bestId;
}
