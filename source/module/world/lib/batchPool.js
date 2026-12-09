// BatchedMesh pool sharing geometry & materials across repeated glTF models in the scene.
import { BatchedMesh, DoubleSide, Group, Matrix4, Object3D, Ray } from 'three';
import { computeCompiledPartsBounds, extractMergedMaterialBuckets } from './batchGeometry.js';

export function batchPoolCreate({ scene, cfg = {} }) {
  const settings = {
    initialCapacity    : cfg.initialCapacity ?? 32,
    minCapacity        : cfg.minCapacity ?? 4,
    growthFactor       : cfg.growthFactor ?? 2,
    maxShadowTriangles : cfg.maxShadowTriangles ?? 50000,
    rootGroupName      : cfg.rootGroupName ?? 'BatchedWorldRoot',
  };

  const batchRoot = new Group();
  batchRoot.name = settings.rootGroupName;
  batchRoot.userData.excludeFromHierarchy = true;
  batchRoot.userData.isEnvironment = true;
  scene.add(batchRoot);

  const templates = new Map();
  const proxies   = new Map();
  let dirty       = false;

  const invWorld   = new Matrix4();
  const instMat    = new Matrix4();
  const fullWorld  = new Matrix4();
  const localRay   = new Ray();

  function attachBatchRaycast(batchedMesh, partGeo, entry) {
    batchedMesh.raycast = (raycaster, intersects) => {
      if (!batchedMesh.visible || !partGeo.boundsTree) return;
      for (const instanceId of entry.activeInstances.values()) {
        if (!batchedMesh.getVisibleAt(instanceId)) continue;
        batchedMesh.getMatrixAt(instanceId, instMat);
        fullWorld.multiplyMatrices(batchedMesh.matrixWorld, instMat);
        invWorld.copy(fullWorld).invert();
        localRay.copy(raycaster.ray).applyMatrix4(invWorld);

        const hit = partGeo.boundsTree.raycastFirst(localRay, DoubleSide);
        if (!hit) continue;
        hit.point.applyMatrix4(fullWorld);
        hit.distance = raycaster.ray.origin.distanceTo(hit.point);
        if (hit.distance < raycaster.near || hit.distance > raycaster.far) continue;
        if (hit.face?.normal) hit.face.normal.transformDirection(fullWorld);
        hit.object = batchedMesh;
        hit.batchId = instanceId;
        intersects.push(hit);
      }
    };
  }

  function makeBatched(cap, part) {
    const mesh = new BatchedMesh(cap, part.vertexCount, part.indexCount, part.material);
    mesh.castShadow = part.indexCount / 3 < settings.maxShadowTriangles && part.castShadow;
    mesh.receiveShadow = part.receiveShadow;
    mesh.perObjectFrustumCulled = true;
    mesh.sortObjects = false;
    mesh.frustumCulled = false;
    return mesh;
  }

  function getOrCreateTemplate(key, gltfScene) {
    if (templates.has(key)) return templates.get(key);
    const parts = extractMergedMaterialBuckets(gltfScene);
    if (!parts) return null;

    const batches = parts.map((part) => {
      const cap = Math.max(settings.minCapacity, settings.initialCapacity);
      const batchedMesh = makeBatched(cap, part);
      const geometryId  = batchedMesh.addGeometry(part.geometry);
      batchRoot.add(batchedMesh);
      const entry = { batchedMesh, geometryId, part, capacity: cap, activeInstances: new Map() };
      attachBatchRaycast(batchedMesh, part.geometry, entry);
      return entry;
    });
    const tpl = { key, parts, batches };
    templates.set(key, tpl);
    return tpl;
  }

  function growBatch(entry) {
    const nextCap = entry.capacity * settings.growthFactor;
    const oldMesh = entry.batchedMesh;
    const newMesh = makeBatched(nextCap, entry.part);
    const newGeoId = newMesh.addGeometry(entry.part.geometry);
    const nextMap  = new Map();

    for (const [entityId, oldId] of entry.activeInstances.entries()) {
      const newId = newMesh.addInstance(newGeoId);
      oldMesh.getMatrixAt(oldId, instMat);
      newMesh.setMatrixAt(newId, instMat);
      newMesh.setVisibleAt(newId, oldMesh.getVisibleAt(oldId));
      nextMap.set(entityId, newId);
    }
    batchRoot.remove(oldMesh);
    oldMesh.dispose();
    batchRoot.add(newMesh);
    entry.batchedMesh = newMesh;
    entry.geometryId  = newGeoId;
    entry.capacity    = nextCap;
    entry.activeInstances = nextMap;
    attachBatchRaycast(newMesh, entry.part.geometry, entry);
  }

  function allocateSlots(entityId, tpl) {
    return tpl.batches.map((entry) => {
      if (entry.activeInstances.size >= entry.capacity) growBatch(entry);
      const instanceId = entry.batchedMesh.addInstance(entry.geometryId);
      entry.activeInstances.set(entityId, instanceId);
      return { batchEntry: entry, instanceId };
    });
  }

  function removeProxy(entityId) {
    const rec = proxies.get(entityId);
    if (!rec) return false;
    for (const { batchEntry } of rec.slots) {
      const iid = batchEntry.activeInstances.get(entityId);
      if (iid !== undefined) {
        batchEntry.batchedMesh.deleteInstance(iid);
        batchEntry.activeInstances.delete(entityId);
      }
    }
    proxies.delete(entityId);
    return true;
  }

  return {
    batchRoot,
    markDirty() { dirty = true; },
    spawnBatchedProxy(entityId, key, gltfScene, { name } = {}) {
      const tpl = getOrCreateTemplate(key, gltfScene);
      if (!tpl) return null;
      if (proxies.has(entityId)) removeProxy(entityId);
      const proxy = new Object3D();
      proxy.name = name || entityId;
      proxy.userData.isBatchedProxy = true;
      proxy.userData.batchedKey = key;
      const slots = allocateSlots(entityId, tpl);
      proxies.set(entityId, { proxy, tpl, slots });
      dirty = true;
      return proxy;
    },
    cloneBatchedProxy(sourceEntityId, newEntityId, { name } = {}) {
      const rec = proxies.get(sourceEntityId);
      if (!rec) return null;
      if (proxies.has(newEntityId)) removeProxy(newEntityId);
      const proxy = new Object3D();
      proxy.name = name || newEntityId;
      proxy.position.copy(rec.proxy.position);
      proxy.quaternion.copy(rec.proxy.quaternion);
      proxy.scale.copy(rec.proxy.scale);
      proxy.userData.isBatchedProxy = true;
      proxy.userData.batchedKey = rec.tpl.key;
      const slots = allocateSlots(newEntityId, rec.tpl);
      proxies.set(newEntityId, { proxy, tpl: rec.tpl, slots });
      dirty = true;
      return proxy;
    },
    removeProxy,
    syncTransforms() {
      if (!dirty || proxies.size === 0) return;
      for (const [entityId, { proxy, slots }] of proxies.entries()) {
        proxy.updateWorldMatrix(true, false);
        const visible = Boolean(proxy.visible && proxy.parent);
        for (const { batchEntry } of slots) {
          const iid = batchEntry.activeInstances.get(entityId);
          if (iid === undefined) continue;
          batchEntry.batchedMesh.setMatrixAt(iid, proxy.matrixWorld);
          batchEntry.batchedMesh.setVisibleAt(iid, visible);
        }
      }
      for (const tpl of templates.values()) {
        for (const entry of tpl.batches) {
          if (entry.activeInstances.size > 0) entry.batchedMesh.computeBoundingSphere();
        }
      }
      dirty = false;
    },
    resolveEntityFromHit(batchedMesh, batchId) {
      if (!batchedMesh || batchId == null) return null;
      for (const tpl of templates.values()) {
        for (const entry of tpl.batches) {
          if (entry.batchedMesh !== batchedMesh) continue;
          for (const [entityId, iid] of entry.activeInstances.entries()) {
            if (iid === batchId) return proxies.get(entityId)?.proxy ?? null;
          }
        }
      }
      return null;
    },
    getProxyLocalBounds(entityId) {
      const rec = proxies.get(entityId);
      return rec ? computeCompiledPartsBounds(rec.tpl.parts) : null;
    },
    getProxyRenderParts(entityId) {
      const rec = proxies.get(entityId);
      return rec ? { proxy: rec.proxy, parts: rec.tpl.parts } : null;
    },
    dispose() {
      for (const tpl of templates.values()) {
        for (const entry of tpl.batches) {
          batchRoot.remove(entry.batchedMesh);
          entry.batchedMesh.dispose();
        }
        for (const part of tpl.parts) part.geometry.dispose();
      }
      templates.clear();
      proxies.clear();
      scene.remove(batchRoot);
    },
  };
}
