// Center-screen raycast helper for finding the closest interactive entity in front of the player camera.
import { Raycaster, Vector2, Vector3 } from 'three';

const raycaster = new Raycaster();
const centerNdc = new Vector2(0, 0);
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

export function findLookTarget(world, camera, { maxDistance = 6, lightPickRadius = 0.45, defaultPrompt = 'Interact' } = {}) {
  if (!world || !camera) return null;
  raycaster.setFromCamera(centerNdc, camera);
  raycaster.far = maxDistance;

  const roots = [];
  const batch = world.batchPool?.();
  if (batch?.batchRoot) roots.push(batch.batchRoot);
  const wRoots = world.roots?.();
  if (wRoots?.entities) roots.push(wRoots.entities);

  let bestId   = null;
  let bestDist = maxDistance;

  const hits = raycaster.intersectObjects(roots, true);
  for (const hit of hits) {
    if (hit.distance > bestDist) break;
    const id = resolveEntityId(hit.object, hit.batchId, world);
    if (id) {
      bestId   = id;
      bestDist = hit.distance;
      break;
    }
  }

  // Also test lights in LightingRig within reach
  const maxRadiusSq = lightPickRadius * lightPickRadius;
  for (const child of wRoots?.lighting?.children ?? []) {
    if (!child.visible || !child.userData?.entityId) continue;
    child.getWorldPosition(lightPos);
    const dist = raycaster.ray.origin.distanceTo(lightPos);
    if (dist >= bestDist) continue;
    if (raycaster.ray.distanceSqToPoint(lightPos) <= maxRadiusSq) {
      bestId   = child.userData.entityId;
      bestDist = dist;
    }
  }

  if (!bestId) return null;
  const entry = world.entity(bestId);
  const spec  = entry?.data?.metadata?.interaction;
  if (!spec || typeof spec.action !== 'string' || !spec.action) return null;

  return {
    entityId : bestId,
    name     : entry.object?.name || entry.data.name || bestId,
    action   : spec.action,
    prompt   : spec.prompt || `${defaultPrompt} ${entry.object?.name || entry.data.name || ''}`.trim(),
    distance : bestDist,
    params   : spec.params ?? {},
  };
}
