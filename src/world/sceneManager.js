import * as THREE from 'three';
import worldSettings from '@/config/worldSettings.json';
import { makeUniqueSceneName, stripDuplicateSuffix, stripSceneExtension } from '@/utils/sceneName.js';
import { readThemeToken } from '@/utils/themeColors.js';

export class SceneManager {
  constructor({
    eventBus,
    resourceTracker = null,
    defaultSceneName = worldSettings.defaultSceneName,
  }) {
    if (!eventBus) throw new Error('SceneManager requires an EventBus instance.');

    this.eventBus = eventBus;
    this.resourceTracker = resourceTracker;
    this.defaultSceneName = defaultSceneName;

    this.scene = new THREE.Scene();
    this.scene.name = defaultSceneName;

    // Dedicated container for user/scene-serialized entities (excludes guides & lighting rig)
    this.worldGroup = new THREE.Group();
    this.worldGroup.name = worldSettings.worldGroupName;
    this.scene.add(this.worldGroup);

    this.entities = new Map();
    this.materialCache = new Map();
    this.selectedIds = new Set();

    this._unsubs = this._bindEvents();
    this.syncViewportBackdrop();
  }

  setSceneNameFromFile(fileName) {
    const nextName = stripSceneExtension(fileName) || this.defaultSceneName;
    if (this.scene.name !== nextName) {
      this.scene.name = nextName;
      this.eventBus.emit('scene:hierarchyChanged', { sceneName: nextName });
    }
    return nextName;
  }

  _bindEvents() {
    const syncName = ({ fileName, logicalPath } = {}) => {
      const target = fileName ?? logicalPath;
      if (target) this.setSceneNameFromFile(target);
    };

    return [
      this.eventBus.on('theme:applied', () => this.syncViewportBackdrop()),
      this.eventBus.on('scene:loaded', syncName),
      this.eventBus.on('scene:saved', syncName),
      this.eventBus.on('input:action:down', ({ action } = {}) => {
        if (action === 'tool.cancel' && this.selectedIds.size > 0) {
          this.clearSelection();
        } else if (action === 'scene.delete' && this.selectedIds.size > 0) {
          this.deleteSelected();
        }
      }),
    ];
  }

  syncViewportBackdrop() {
    const raw = readThemeToken(worldSettings.viewportBackdropToken);
    if (!raw) return;

    const color = new THREE.Color().setStyle(raw);
    this.scene.background = color;
    this.eventBus.emit('scene:backdropChanged', { color: color.clone(), cssValue: raw });
  }

  addEntity(id, object3D, metadata = {}, container = null) {
    if (!id || !object3D) {
      throw new Error('SceneManager.addEntity requires an id and Object3D.');
    }
    if (this.entities.has(id)) {
      this.removeEntity(id);
    }

    const targetContainer =
      container ??
      (object3D.isLight && this.lightingGroup ? this.lightingGroup : this.worldGroup);

    object3D.userData.entityId = id;
    object3D.userData.entityMeta = { ...metadata };

    targetContainer.add(object3D);
    this.entities.set(id, { id, object: object3D, metadata: object3D.userData.entityMeta });
    this.resourceTracker?.track?.(object3D);

    this.eventBus.emit('scene:entityAdded', {
      id,
      object: object3D,
      metadata: object3D.userData.entityMeta,
    });
    this.eventBus.emit('scene:changed', { reason: 'add', id });
    return object3D;
  }

  duplicateEntity(sourceOrId) {
    const sourceId =
      typeof sourceOrId === 'string' ? sourceOrId : sourceOrId?.userData?.entityId;
    const entry = sourceId ? this.entities.get(sourceId) : null;
    const sourceObj = entry?.object ?? (typeof sourceOrId === 'object' ? sourceOrId : null);
    if (!sourceObj) return null;

    const baseName = stripDuplicateSuffix((sourceObj.name || 'Entity').replace(/\s*\(\d+\)$/, ''));
    const nextName = makeUniqueSceneName(this.scene, `${baseName}.1`);

    const newId = `entity_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nextMeta = structuredClone(entry?.metadata ?? sourceObj.userData?.entityMeta ?? {});
    nextMeta.name = nextName;

    let cloneObj = null;
    if (sourceObj.userData?.isBatchedProxy && sourceId && this.batchPool?.cloneBatchedProxy) {
      cloneObj = this.batchPool.cloneBatchedProxy(sourceId, newId, { name: nextName });
    }

    if (!cloneObj) {
      cloneObj = sourceObj.clone(true);
      cloneObj.name = nextName;
      cloneObj.position.copy(sourceObj.position);
      cloneObj.quaternion.copy(sourceObj.quaternion);
      cloneObj.scale.copy(sourceObj.scale);
      cloneObj.userData = {
        ...structuredClone(sourceObj.userData ?? {}),
        entityId: newId,
        entityMeta: nextMeta,
        isBatchedProxy: false,
      };
    }

    this.addEntity(newId, cloneObj, nextMeta);
    cloneObj.updateMatrixWorld(true);
    this.batchPool?.syncTransforms?.();
    return cloneObj;
  }

  removeEntity(id) {
    const entry = this.entities.get(id);
    if (!entry) return false;

    if (this.selectedId === id) {
      this.clearSelection();
    }

    if (entry.object?.userData?.isBatchedProxy) {
      this.batchPool?.removeProxy?.(id);
    }

    if (entry.object?.target?.parent) {
      entry.object.target.parent.remove(entry.object.target);
    }

    if (entry.object?.parent) {
      entry.object.parent.remove(entry.object);
    } else {
      this.worldGroup.remove(entry.object);
    }
    this.resourceTracker?.release?.(entry.object);
    this.entities.delete(id);

    this.eventBus.emit('scene:entityRemoved', { id });
    this.eventBus.emit('scene:changed', { reason: 'remove', id });
    return true;
  }

  getEntity(id) {
    return this.entities.get(id) ?? null;
  }

  get selectedEntity() {
    return this.selectedId ? (this.entities.get(this.selectedId) ?? null) : null;
  }

  get selectedId() {
    if (this.selectedIds.size === 0) return null;
    let last = null;
    for (const id of this.selectedIds) last = id;
    return last;
  }

  get selectedEntities() {
    const list = [];
    for (const id of this.selectedIds) {
      const entry = this.entities.get(id);
      if (entry) list.push(entry);
    }
    return list;
  }

  _emitSelectionChanged() {
    const entries = this.selectedEntities;
    const objects = entries.map((e) => e.object);
    const ids = entries.map((e) => e.id);
    const primary = entries[entries.length - 1] ?? null;

    this.eventBus.emit('scene:selectionChanged', {
      id: primary?.id ?? null,
      object: primary?.object ?? null,
      metadata: primary?.metadata ?? null,
      ids,
      objects,
    });
  }

  select(id, { additive = false } = {}) {
    if (id === null || id === undefined) {
      this.clearSelection();
      return;
    }
    if (!this.entities.has(id)) return;

    if (!additive) {
      if (this.selectedIds.size === 1 && this.selectedIds.has(id)) return;
      this.selectedIds.clear();
      this.selectedIds.add(id);
    } else if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
    } else {
      this.selectedIds.add(id);
    }

    this._emitSelectionChanged();
  }

  setSelection(ids = []) {
    this.selectedIds.clear();
    for (const id of ids) {
      if (this.entities.has(id)) {
        this.selectedIds.add(id);
      }
    }
    this._emitSelectionChanged();
  }

  clearSelection() {
    if (this.selectedIds.size === 0) return;
    this.selectedIds.clear();
    this._emitSelectionChanged();
  }

  deleteSelected() {
    const toDelete = [...this.selectedIds];
    if (toDelete.length === 0) return 0;
    this.clearSelection();
    let count = 0;
    for (const id of toDelete) {
      if (this.removeEntity(id)) count += 1;
    }
    return count;
  }

  /** True when every object is a direct child of one entity container (World or Lighting) so they can be reordered together. */
  canReorder(objects = []) {
    if (!objects.length) return false;
    const parent = objects[0]?.parent ?? null;
    if (!parent || (parent !== this.worldGroup && parent !== this.lightingGroup)) return false;
    return objects.every((o) => o?.parent === parent && o.userData?.entityId);
  }

  /**
   * Moves `objects` (same container) next to `targetObject`. Container order is the hierarchy order:
   * Lighting and World never mix, and newly added entities simply append at the bottom.
   * Pass `targetObject = null` to move to the bottom.
   */
  reorderEntities(objects, targetObject = null, { after = false } = {}) {
    if (!this.canReorder(objects)) return false;
    const parent = objects[0].parent;
    if (targetObject && targetObject.parent !== parent) return false;

    const moving = parent.children.filter((c) => objects.includes(c));
    if (moving.length === 0 || moving.includes(targetObject)) return false;

    const rest = parent.children.filter((c) => !moving.includes(c));
    let at = targetObject ? rest.indexOf(targetObject) : rest.length;
    if (at < 0) at = rest.length;
    else if (targetObject && after) at += 1;
    rest.splice(at, 0, ...moving);

    const unchanged = rest.length === parent.children.length && rest.every((c, i) => c === parent.children[i]);
    if (unchanged) return false;

    parent.children.length = 0;
    parent.children.push(...rest);
    this.eventBus.emit('scene:changed', { reason: 'reorder' });
    return true;
  }

  getCachedMaterial(key, factoryFn) {
    if (this.materialCache.has(key)) {
      return this.materialCache.get(key);
    }
    const material = factoryFn();
    this.materialCache.set(key, material);
    this.resourceTracker?.track?.(material);
    return material;
  }

  clearEntities() {
    this.clearSelection();
    for (const id of [...this.entities.keys()]) {
      this.removeEntity(id);
    }
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
    this.clearEntities();
    for (const material of this.materialCache.values()) {
      material.dispose?.();
    }
    this.materialCache.clear();
  }
}
