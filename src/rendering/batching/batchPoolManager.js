import * as THREE from 'three';
import renderSettings from '@/config/renderSettings.json';
import { ensureBvhPatched } from '@/utils/bvhSetup.js';
import {
  extractMergedMaterialBuckets,
  computeCompiledPartsBounds,
} from './batchGeometryCompiler.js';

ensureBvhPatched();

const BATCH_CFG = renderSettings.batchPool;

export class BatchPoolManager {
  constructor({ scene, eventBus, initialCapacity = BATCH_CFG.initialCapacity }) {
    if (!scene) throw new Error('BatchPoolManager requires a THREE.Scene.');

    this.scene = scene;
    this.eventBus = eventBus ?? null;
    this.initialCapacity = Math.max(BATCH_CFG.minCapacity, initialCapacity);

    this.batchRoot = new THREE.Group();
    this.batchRoot.name = BATCH_CFG.rootGroupName;
    this.batchRoot.userData.excludeFromHierarchy = true;
    this.scene.add(this.batchRoot);

    this._templates = new Map();
    this._proxies = new Map();
    this._prewarmPromises = new Map();
    this._dirtyTransforms = false;

    this._unsubs = [
      this.eventBus?.on?.('render:beforeFrame', () => this.syncTransforms()),
      this.eventBus?.on?.('scene:changed', () => {
        this._dirtyTransforms = true;
      }),
      // Live gizmo drags fire this every pointer move; keep BatchedMesh instances in step.
      this.eventBus?.on?.('entity:transformUpdated', () => {
        this._dirtyTransforms = true;
      }),
    ].filter(Boolean);
  }

  _createBatchedMesh(capacity, vertexCount, indexCount, material, castShadow) {
    const batchedMesh = new THREE.BatchedMesh(capacity, vertexCount, indexCount, material);
    batchedMesh.castShadow = castShadow;
    batchedMesh.receiveShadow = true;
    batchedMesh.perObjectFrustumCulled = true;
    batchedMesh.sortObjects = false;
    batchedMesh.frustumCulled = false;
    return batchedMesh;
  }

  _getOrCreateTemplate(logicalPath, gltfScene) {
    if (this._templates.has(logicalPath)) {
      return this._templates.get(logicalPath);
    }

    const compiledParts = extractMergedMaterialBuckets(gltfScene);
    if (!compiledParts) return null;

    const batches = compiledParts.map((part) => {
      const cap = this.initialCapacity;
      const batchedMesh = this._createBatchedMesh(
        cap,
        part.vertexCount,
        part.indexCount,
        part.material,
        part.indexCount / 3 < BATCH_CFG.maxShadowTriangles
      );

      const geometryId = batchedMesh.addGeometry(part.geometry);
      this.batchRoot.add(batchedMesh);

      const batchEntry = {
        batchedMesh,
        geometryId,
        capacity: cap,
        vertexCount: part.vertexCount,
        indexCount: part.indexCount,
        activeInstances: new Map(), // entityId -> instanceId
      };
      this._attachBatchRaycast(batchedMesh, part.geometry, batchEntry);
      return batchEntry;
    });

    const template = { logicalPath, compiledParts, batches };
    this._templates.set(logicalPath, template);
    return template;
  }

  _growBatch(batchEntry) {
    const nextCap = batchEntry.capacity * BATCH_CFG.growthFactor;
    const oldMesh = batchEntry.batchedMesh;
    const newMesh = this._createBatchedMesh(
      nextCap,
      batchEntry.vertexCount,
      batchEntry.indexCount,
      oldMesh.material,
      true
    );

    const partGeo = this._findGeometryForBatch(batchEntry);
    const newGeoId = newMesh.addGeometry(partGeo);

    const nextMap = new Map();
    const mat4 = new THREE.Matrix4();

    for (const [entityId, oldInstanceId] of batchEntry.activeInstances.entries()) {
      const newInstanceId = newMesh.addInstance(newGeoId);
      oldMesh.getMatrixAt(oldInstanceId, mat4);
      newMesh.setMatrixAt(newInstanceId, mat4);
      newMesh.setVisibleAt(newInstanceId, oldMesh.getVisibleAt(oldInstanceId));
      nextMap.set(entityId, newInstanceId);
    }

    this.batchRoot.remove(oldMesh);
    oldMesh.dispose();
    this.batchRoot.add(newMesh);

    batchEntry.batchedMesh = newMesh;
    batchEntry.geometryId = newGeoId;
    batchEntry.capacity = nextCap;
    batchEntry.activeInstances = nextMap;
    this._attachBatchRaycast(newMesh, partGeo, batchEntry);
  }

  _findGeometryForBatch(targetBatch) {
    for (const tpl of this._templates.values()) {
      const idx = tpl.batches.indexOf(targetBatch);
      if (idx >= 0) return tpl.compiledParts[idx].geometry;
    }
    return null;
  }

  _allocateProxySlots(entityId, template) {
    const slots = [];
    for (const batchEntry of template.batches) {
      if (batchEntry.activeInstances.size >= batchEntry.capacity) {
        this._growBatch(batchEntry);
      }
      const instanceId = batchEntry.batchedMesh.addInstance(batchEntry.geometryId);
      batchEntry.activeInstances.set(entityId, instanceId);
      slots.push({ batchEntry, instanceId });
    }
    return slots;
  }

  spawnBatchedProxy(entityId, logicalPath, gltfScene, { name } = {}) {
    const template = this._getOrCreateTemplate(logicalPath, gltfScene);
    if (!template) return null;

    if (this._proxies.has(entityId)) {
      this.removeProxy(entityId);
    }

    const proxy = new THREE.Object3D();
    proxy.name = name || entityId;
    proxy.userData.isBatchedProxy = true;
    proxy.userData.batchedLogicalPath = logicalPath;

    const slots = this._allocateProxySlots(entityId, template);
    this._proxies.set(entityId, { proxy, template, slots });
    this._dirtyTransforms = true;
    return proxy;
  }

  cloneBatchedProxy(sourceEntityId, newEntityId, { name } = {}) {
    const record = this._proxies.get(sourceEntityId);
    if (!record) return null;

    if (this._proxies.has(newEntityId)) {
      this.removeProxy(newEntityId);
    }

    const { proxy: srcProxy, template } = record;
    const proxy = new THREE.Object3D();
    proxy.name = name || newEntityId;
    proxy.position.copy(srcProxy.position);
    proxy.quaternion.copy(srcProxy.quaternion);
    proxy.scale.copy(srcProxy.scale);
    proxy.userData.isBatchedProxy = true;
    proxy.userData.batchedLogicalPath = template.logicalPath;

    const slots = this._allocateProxySlots(newEntityId, template);
    this._proxies.set(newEntityId, { proxy, template, slots });
    this._dirtyTransforms = true;
    return proxy;
  }

  removeProxy(entityId) {
    const record = this._proxies.get(entityId);
    if (!record) return false;

    for (const { batchEntry } of record.slots) {
      const currentInstanceId = batchEntry.activeInstances.get(entityId);
      if (currentInstanceId !== undefined) {
        batchEntry.batchedMesh.deleteInstance(currentInstanceId);
        batchEntry.activeInstances.delete(entityId);
      }
    }

    this._proxies.delete(entityId);
    return true;
  }

  syncTransforms() {
    if (this._proxies.size === 0 || !this._dirtyTransforms) return;

    for (const [entityId, { proxy, slots }] of this._proxies.entries()) {
      proxy.updateWorldMatrix(true, false);
      const visible = Boolean(proxy.visible && proxy.parent);

      for (const { batchEntry } of slots) {
        const instanceId = batchEntry.activeInstances.get(entityId);
        if (instanceId === undefined) continue;
        batchEntry.batchedMesh.setMatrixAt(instanceId, proxy.matrixWorld);
        batchEntry.batchedMesh.setVisibleAt(instanceId, visible);
      }
    }

    for (const tpl of this._templates.values()) {
      for (const batchEntry of tpl.batches) {
        if (batchEntry.activeInstances.size > 0) {
          batchEntry.batchedMesh.computeBoundingSphere();
        }
      }
    }

    this._dirtyTransforms = false;
  }

  resolveEntityFromHit(batchedMesh, batchId) {
    if (!batchedMesh || batchId === undefined || batchId === null) return null;

    for (const tpl of this._templates.values()) {
      for (const batchEntry of tpl.batches) {
        if (batchEntry.batchedMesh !== batchedMesh) continue;
        for (const [entityId, instanceId] of batchEntry.activeInstances.entries()) {
          if (instanceId === batchId) {
            return this._proxies.get(entityId)?.proxy ?? null;
          }
        }
      }
    }
    return null;
  }

  getProxyLocalBounds(entityId) {
    const record = this._proxies.get(entityId);
    if (!record) return null;
    return computeCompiledPartsBounds(record.template.compiledParts);
  }

  getProxyRenderParts(entityId) {
    const record = this._proxies.get(entityId);
    if (!record) return null;
    return {
      proxy: record.proxy,
      parts: record.template.compiledParts,
    };
  }

  forEachActiveCollider(callback) {
    if (this._proxies.size === 0) return;

    for (const { proxy, template } of this._proxies.values()) {
      if (!proxy.visible || !proxy.parent) continue;
      proxy.updateWorldMatrix(true, false);

      for (const part of template.compiledParts) {
        const bvh = part.geometry?.boundsTree;
        if (!bvh) continue;
        callback({
          bvh,
          geometry: part.geometry,
          proxy,
          matrixWorld: proxy.matrixWorld,
          boundingBox: part.geometry.boundingBox,
        });
      }
    }
  }

  getTemplateSnapshot(logicalPath) {
    const tpl = this._templates.get(logicalPath);
    if (!tpl) return null;
    return {
      parts: tpl.compiledParts,
      bounds: computeCompiledPartsBounds(tpl.compiledParts),
    };
  }

  _attachBatchRaycast(batchedMesh, partGeometry, batchEntry) {
    const invWorldMat = new THREE.Matrix4();
    const instanceMat = new THREE.Matrix4();
    const fullWorldMat = new THREE.Matrix4();
    const localRay = new THREE.Ray();

    batchedMesh.raycast = (raycaster, intersects) => {
      if (!batchedMesh.visible || !partGeometry.boundsTree) return;

      for (const instanceId of batchEntry.activeInstances.values()) {
        if (!batchedMesh.getVisibleAt(instanceId)) continue;

        batchedMesh.getMatrixAt(instanceId, instanceMat);
        fullWorldMat.multiplyMatrices(batchedMesh.matrixWorld, instanceMat);
        invWorldMat.copy(fullWorldMat).invert();

        localRay.copy(raycaster.ray).applyMatrix4(invWorldMat);

        const hit = partGeometry.boundsTree.raycastFirst(localRay, THREE.DoubleSide);
        if (!hit) continue;

        hit.point.applyMatrix4(fullWorldMat);
        hit.distance = raycaster.ray.origin.distanceTo(hit.point);
        if (hit.distance < raycaster.near || hit.distance > raycaster.far) continue;

        if (hit.face?.normal) {
          hit.face.normal.transformDirection(fullWorldMat);
        }
        hit.object = batchedMesh;
        hit.batchId = instanceId;
        intersects.push(hit);
      }
    };
  }

  async prewarmTemplate(logicalPath, assetResolver) {
    if (!logicalPath || this._templates.has(logicalPath)) return;
    const lower = logicalPath.toLowerCase();
    if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) return;

    if (this._prewarmPromises.has(logicalPath)) {
      return this._prewarmPromises.get(logicalPath);
    }

    const job = (async () => {
      try {
        const gltf = await assetResolver.loadAsset(logicalPath);
        await new Promise((r) => setTimeout(r, 0));
        this._getOrCreateTemplate(logicalPath, gltf.scene);
      } catch {
        // Ignore prewarm failures; normal spawn handles errors
      } finally {
        this._prewarmPromises.delete(logicalPath);
      }
    })();

    this._prewarmPromises.set(logicalPath, job);
    return job;
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];

    for (const tpl of this._templates.values()) {
      for (const batchEntry of tpl.batches) {
        this.batchRoot.remove(batchEntry.batchedMesh);
        batchEntry.batchedMesh.dispose();
      }
      for (const part of tpl.compiledParts) {
        part.geometry.dispose();
      }
    }

    this._templates.clear();
    this._proxies.clear();
    this._prewarmPromises.clear();
    this.scene.remove(this.batchRoot);
  }
}
