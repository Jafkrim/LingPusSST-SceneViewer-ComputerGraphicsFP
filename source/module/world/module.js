// Host of the world feature: owns the Three.js Scene, BatchedMesh pool, directional shadow fitter,
// entity & environment plugins, and provides both the "world" and "spatial" services.
import { Group, Scene, Vector3 } from 'three';
import { objectDispose }   from '../../shared/disposal/objectDispose.js';
import { nameUnique }      from '../../shared/naming/nameUnique.js';
import { pluginTrack }     from '../../shared/plugin/pluginTrack.js';
import { batchPoolCreate } from './lib/batchPool.js';
import { shadowFitCreate } from './lib/directionalShadowFit.js';
import { syncLightTransform } from './lib/lightSync.js';
import { applyMaterialOverrides } from './lib/materialOverride.js';
import { solidSetCreate }  from './lib/solidSet.js';
import { computeBottomOffsetY, findSurfaceSnapPoint } from './lib/surfaceSnap.js';
import { transformApply }  from './lib/transformKeep.js';

let hostCtx   = null;
let scene     = null;
let tracker   = null;
let store     = null;
let solids    = null;
let batchPool = null;
let shadowFit = null;

const here = new Vector3();

function sceneChoose(ctx) {
  const content = ctx.service.require('content');
  const asked   = ctx.mode.params?.[ctx.settings.get('sceneParam')];
  if (typeof asked === 'string' && asked !== '') {
    if (content.scene(asked)) return asked;
    ctx.log.warn(`scene "${asked}" is not in the content, the default scene is used`);
  }
  return content.defaultScene(ctx.settings.get('defaultPack'));
}

const handlesOf = (ctx) => ctx.settings.get('kinds').flatMap((kind) => ctx.plugins(kind));
const named     = (rule, handle) => rule === handle.id || rule === handle.kind;

function restartWatch(ctx) {
  const changed = new Set();
  let timer = null;

  const run = () => {
    timer = null;
    const handles = handlesOf(ctx);
    const rules   = ctx.settings.get('restartAlso');
    const hit     = new Set();

    for (const id of changed) {
      const source = handles.find((handle) => handle.id === id);
      if (!source || ctx.settings.get('inPlace').includes(id)) continue;
      hit.add(source);
      for (const rule of [source.kind, source.id].flatMap((key) => rules[key] ?? [])) {
        for (const handle of handles) if (named(rule, handle)) hit.add(handle);
      }
    }
    changed.clear();
    for (const handle of handles.filter((item) => hit.has(item)).reverse()) if (handle.active) handle.deactivate();
    tracker.sync().catch((error) => ctx.log.error(`applying a setting failed: ${error.message}`));
  };

  ctx.on('settings:changed', ({ module }) => {
    changed.add(module);
    globalThis.clearTimeout(timer);
    timer = globalThis.setTimeout(run, ctx.settings.get('restartDelay'));
  });
  ctx.scope.add(() => { globalThis.clearTimeout(timer); changed.clear(); });
}

function takenNames() {
  return new Set([...store.entities.values()].map(({ object, data }) => object?.name || data.name).filter(Boolean));
}

function makeEntityId(prefix = 'entity') {
  const rand = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}`;
}

export default {
  init(ctx) {
    hostCtx   = ctx;
    scene     = new Scene();
    batchPool = batchPoolCreate({ scene, cfg: ctx.settings.get('batchPool') });
    shadowFit = shadowFitCreate({ provider: () => store?.roots?.entities ?? scene });

    solids = solidSetCreate({
      shapes     : (name, object) => store.collider(name)?.shapes(object) ?? null,
      warn       : (text) => ctx.log.warn(text),
      slack      : () => ctx.settings.get('pushSlack'),
      iterations : () => ctx.settings.get('pushIterations'),
      backfaces  : () => ctx.settings.get('rayBackfaces'),
    });

    const removeEntity = (id, { silent = false } = {}) => {
      const entry = store.entities.get(id);
      if (!entry) return false;
      const { object } = entry;
      if (object?.userData?.isBatchedProxy) {
        batchPool?.removeProxy(id);
        object.parent?.remove(object);
      } else {
        if (object?.target?.parent) object.target.parent.remove(object.target);
        objectDispose(object);
      }
      store.entities.delete(id);
      shadowFit?.markDirty();
      if (!silent) {
        ctx.emit('world:entityRemoved', { id });
        ctx.emit('world:changed', { reason: 'remove', id });
      }
      return true;
    };

    const clearEntities = () => {
      for (const id of [...store.entities.keys()]) removeEntity(id, { silent: true });
    };

    const spawnEntity = async (raw, { silent = false, isTokenValid = () => true } = {}) => {
      const entity = {
        id        : raw.id || makeEntityId(raw.asset?.type || 'entity'),
        name      : raw.name || raw.id || 'Entity',
        category  : raw.category ?? '',
        ...(raw.asset !== undefined && { asset: structuredClone(raw.asset) }),
        transform : raw.transform ?? {},
        metadata  : structuredClone(raw.metadata ?? {}),
      };
      if (store.entities.has(entity.id)) removeEntity(entity.id, { silent: true });

      const type    = entity.asset?.type ?? null;
      const builder = type ? store.builder(type) : null;
      if (type && !builder) ctx.log.warn(`entity "${entity.id}": no entity plugin "${type}", it is placed as an empty group`);
      const object  = await builder?.build(entity);
      if (!isTokenValid()) {
        if (object?.userData?.isBatchedProxy) batchPool?.removeProxy(entity.id);
        else if (object) objectDispose(object);
        return null;
      }

      const finalObj = object ?? new Group();
      finalObj.name = entity.name;
      finalObj.userData.entityId = entity.id;
      transformApply(finalObj, entity.transform);
      if (finalObj.isLight) syncLightTransform(finalObj);
      else if (entity.metadata?.material) applyMaterialOverrides(finalObj, entity.metadata.material);

      const container = (finalObj.isLight && store.roots?.lighting) ? store.roots.lighting : (store.roots?.entities ?? scene);
      container.add(finalObj);
      finalObj.updateMatrixWorld(true);
      store.entities.set(entity.id, { data: entity, object: finalObj });
      batchPool?.markDirty();
      shadowFit?.markDirty();

      if (!silent) {
        batchPool?.syncTransforms();
        ctx.emit('world:entityAdded', { id: entity.id, data: entity, object: finalObj });
        ctx.emit('world:changed', { reason: 'add', id: entity.id });
      }
      return store.entities.get(entity.id);
    };

    store = {
      solids,
      batchPool,
      shadowFit,
      roots         : null,
      environments  : new Map(),
      guides        : null,
      hdri          : null,
      info          : { id: null, name: null, hdri: null },
      entities      : new Map(),
      builder       : (type) => tracker?.entries().find(({ handle, value }) => handle.kind === 'entity' && handle.file === type && typeof value?.build === 'function')?.value ?? null,
      collider      : (name) => tracker?.entries().find(({ handle, value }) => handle.kind === 'collider' && handle.file === name && typeof value?.shapes === 'function')?.value ?? null,
      removeEntity,
      clearEntities,
      spawnEntity,
      loadSceneById : null,
      loadSceneData : null,
      resetEmpty    : null,
      get schemaVersion()    { return ctx.settings.get('schemaVersion'); },
      get spawnCategory()    { return ctx.settings.get('spawnCategory'); },
      get defaultSceneName() { return ctx.settings.get('defaultSceneName'); },
    };

    ctx.service.provide('world', {
      scene,
      sceneId          : () => store.info.id,
      sceneName        : () => store.info.name,
      setSceneId(id) {
        const next = id ? String(id) : null;
        if (store.info.id === next) return false;
        store.info.id = next;
        ctx.emit('world:sceneIdChanged', { id: next });
        return true;
      },
      defaultSceneName : () => store.defaultSceneName,
      spawnCategory    : () => store.spawnCategory,
      currentHdri      : () => store.info.hdri,
      roots            : () => store.roots,
      batchPool        : () => batchPool,
      guides           : () => store.guides,
      entities         : () => [...store.entities.values()],
      entity           : (id) => store.entities.get(id) ?? null,
      presets          : (kind) => store.builder(kind)?.catalog?.() ?? [],
      environments     : () => [...store.environments.values()].map((e) => ({ id: e.id, label: e.label, visible: e.getVisible() })),

      setEnvironmentVisible(id, visible) {
        const entry = store.environments.get(id);
        if (!entry) return false;
        entry.setVisible(Boolean(visible));
        ctx.emit('world:environmentChanged', { id, visible: entry.getVisible() });
        return true;
      },

      setHdri : (logicalPath) => (logicalPath ? store.hdri?.load(logicalPath) : Promise.resolve(store.hdri?.clear())),

      spawn() {
        const found = [...store.entities.values()].find(({ data }) => data.category === store.spawnCategory);
        if (!found) return null;
        found.object.getWorldPosition(here);
        return { position: { x: here.x, y: here.y, z: here.z }, yaw: found.object.rotation.y };
      },

      serialize : () => tracker?.entries().find(({ value }) => typeof value?.serialize === 'function')?.value.serialize() ?? null,

      spawnEntity,

      async spawnAsset(logicalPath, { transform, name, category, metadata, id } = {}) {
        const lower = String(logicalPath ?? '').toLowerCase();
        if (lower.endsWith('.hdr') || lower.endsWith('.exr')) {
          await store.hdri?.load(logicalPath);
          return null;
        }
        const record = ctx.service.require('content').asset(logicalPath);
        const type   = lower.endsWith('.prefab.json') ? 'prefab' : 'model';
        const base   = (name || record?.name || 'Entity').replace(/\s+/g, '');
        const unique = nameUnique(base, takenNames());
        return spawnEntity({
          id        : id || makeEntityId(type),
          name      : unique,
          category  : category ?? (type === 'prefab' ? 'prefabs' : 'models'),
          asset     : { type, path: logicalPath },
          transform : transform ?? { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
          metadata  : metadata ?? {},
        });
      },

      // A preset is described by its builder: builder.preset(presetType) -> { asset, category, metadata } | null.
      async spawnPreset(kind, presetType, { label, position, rotation, scale } = {}) {
        const builder = store.builder(kind);
        const spec    = typeof builder?.preset === 'function' ? builder.preset(presetType) : null;
        if (!spec) {
          ctx.log.warn(`no preset "${presetType}" in the entity plugin "${kind}"`);
          return null;
        }
        const base   = String(label || presetType || kind).replace(/\s+/g, '');
        const unique = nameUnique(base, takenNames());
        const defPos = position ?? builder.defaultPosition?.() ?? [0, 0, 0];
        return spawnEntity({
          id        : makeEntityId(kind),
          name      : unique,
          category  : spec.category ?? '',
          asset     : spec.asset,
          transform : { position: [...defPos], rotation: rotation ?? [0, 0, 0], scale: scale ?? [1, 1, 1] },
          metadata  : spec.metadata ?? {},
        });
      },

      removeEntity : (id) => removeEntity(id),

      async duplicateEntities(ids = []) {
        const out = [];
        for (const id of ids) {
          const entry = store.entities.get(id);
          if (!entry) continue;
          const base = (entry.object.name || entry.data.name || 'Entity').replace(/\s*\(\d+\)$/, '');
          const unique = nameUnique(base, takenNames());
          const newId  = makeEntityId(entry.data.asset?.type || 'entity');

          if (entry.object?.userData?.isBatchedProxy) {
            const cloneObj = batchPool.cloneBatchedProxy(id, newId, { name: unique });
            if (cloneObj) {
              cloneObj.userData.entityId = newId;
              const container = store.roots?.entities ?? scene;
              container.add(cloneObj);
              cloneObj.updateMatrixWorld(true);
              const data = { ...structuredClone(entry.data), id: newId, name: unique };
              store.entities.set(newId, { data, object: cloneObj });
              ctx.emit('world:entityAdded', { id: newId, data, object: cloneObj });
              ctx.emit('world:changed', { reason: 'duplicate', id: newId });
              out.push(newId);
              continue;
            }
          }

          const current = tracker?.entries().find(({ value }) => typeof value?.serialize === 'function')?.value.serialize()?.entities?.find((e) => e.id === id);
          const payload = current ?? entry.data;
          const spawned = await spawnEntity({
            ...structuredClone(payload),
            id   : newId,
            name : unique,
          });
          if (spawned) out.push(spawned.data.id);
        }
        batchPool?.syncTransforms();
        shadowFit?.markDirty();
        return out;
      },

      reorderEntities(ids = [], targetId = null, { after = false } = {}) {
        const entries = ids.map((id) => store.entities.get(id)).filter(Boolean);
        if (!entries.length) return false;
        const parent = entries[0].object?.parent;
        if (!parent || (parent !== store.roots?.entities && parent !== store.roots?.lighting)) return false;
        if (!entries.every((e) => e.object?.parent === parent)) return false;

        const targetObj = targetId ? store.entities.get(targetId)?.object ?? null : null;
        if (targetObj && targetObj.parent !== parent) return false;

        const movingSet = new Set(entries.map((e) => e.object));
        const moving    = parent.children.filter((c) => movingSet.has(c));
        if (!moving.length || movingSet.has(targetObj)) return false;

        const rest = parent.children.filter((c) => !movingSet.has(c));
        let at     = targetObj ? rest.indexOf(targetObj) : rest.length;
        if (at < 0) at = rest.length;
        else if (targetObj && after) at += 1;
        rest.splice(at, 0, ...moving);

        if (rest.length === parent.children.length && rest.every((c, i) => c === parent.children[i])) return false;
        parent.children.length = 0;
        parent.children.push(...rest);
        ctx.emit('world:changed', { reason: 'reorder' });
        return true;
      },

      notifyTransformChanged(idOrIds, { commit = false } = {}) {
        const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
        for (const id of ids) {
          const entry = store.entities.get(id);
          if (!entry) continue;
          if (entry.object.isLight) syncLightTransform(entry.object);
          else entry.object.updateMatrixWorld(true);
        }
        batchPool?.markDirty();
        batchPool?.syncTransforms();
        ctx.emit('world:transformUpdated', { ids });
        if (commit) {
          shadowFit?.markDirty();
          ctx.emit('world:entityTransformed', { ids });
          ctx.emit('world:changed', { reason: 'transform', ids });
        }
      },

      setSceneName(name) {
        const next = String(name ?? '').trim() || store.defaultSceneName;
        if (store.info.name === next) return false;
        store.info.name = next;
        ctx.emit('world:changed', { reason: 'rename', name: next });
        return true;
      },

      newScene      : (name) => store.resetEmpty?.(name),
      loadScene     : (id) => store.loadSceneById?.(id) ?? Promise.resolve(false),
      loadSceneData : (json, opts) => store.loadSceneData?.(json, opts) ?? Promise.resolve(false),

      surfaceSnap({ raycaster, ignoreIds = [], snapToVertex = false, vertexRadius = 0.45, bottomOffsetY = 0, firstHitOnly = true }) {
        const roots = [];
        if (batchPool?.batchRoot) roots.push(batchPool.batchRoot);
        if (store.roots?.entities) roots.push(store.roots.entities);
        const ignoreEntities = ignoreIds.map((id) => store.entities.get(id)?.object).filter(Boolean);
        return findSurfaceSnapPoint({ raycaster, roots, ignoreEntities, batchPool, snapToVertex, vertexRadius, bottomOffsetY, firstHitOnly });
      },

      computeBottomOffsetY(id, originY) {
        const obj = store.entities.get(id)?.object;
        return obj ? computeBottomOffsetY([obj], originY, batchPool) : 0;
      },
    });

    ctx.service.provide('spatial', {
      raycast  : (origin, direction, far) => solids.raycast(origin, direction, far),
      groundAt : (origin, distance) => solids.groundAt(origin, distance),
      pushOut  : (position, body) => solids.pushOut(position, body),
      empty    : () => solids.empty(),
      stats    : () => solids.stats(),
    });
  },

  async activate(ctx) {
    store.info.id = sceneChoose(ctx);
    tracker = pluginTrack(ctx, ctx.settings.get('kinds'), { api: { scene, store } });
    await tracker.start();
    restartWatch(ctx);
  },

  update(frame) {
    batchPool?.syncTransforms();
    tracker?.update(frame);
  },

  deactivate() {
    tracker?.clear();
    solids?.clear();
  },

  dispose() {
    batchPool?.dispose();
    batchPool = null;
    shadowFit = null;
    scene?.clear();
    hostCtx = null;
  },
};
