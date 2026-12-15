// Loads the scene into Entities & Lighting containers and wires store load/reload actions.
import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { sceneParse }    from '../lib/sceneParse.js';
import { Group }         from 'three';

export async function activate(ctx, { scene, store }) {
  const entitiesRoot = new Group();
  entitiesRoot.name = 'WorldEntities';
  const lightingRoot = new Group();
  lightingRoot.name = 'LightingRig';
  scene.add(lightingRoot, entitiesRoot);
  store.roots = { entities: entitiesRoot, lighting: lightingRoot };

  let opToken = 0;

  async function applyParsed(parsed, { id = null, nameFallback = '' } = {}) {
    const token = ++opToken;
    store.clearEntities();
    store.info.id   = id;
    store.info.name = parsed.name || nameFallback || store.defaultSceneName;

    if (parsed.environment) {
      await store.hdri?.load?.(parsed.environment).catch((err) => ctx.log.warn(`failed to load HDRI: ${err.message}`));
    } else {
      store.hdri?.clear?.();
    }
    if (token !== opToken) return false;

    for (const entity of parsed.entities) {
      if (token !== opToken) return false;
      await store.spawnEntity(entity, { silent: true, opToken: token, isTokenValid: () => token === opToken });
    }
    if (token !== opToken) return false;

    store.batchPool?.syncTransforms?.();
    store.shadowFit?.markDirty?.();
    if (![...store.entities.values()].some(({ data }) => data.category === store.spawnCategory)) {
      ctx.log.warn(`scene "${id ?? store.info.name}" has no "${store.spawnCategory}" entity: player starts at mode default`);
    }
    ctx.emit('world:sceneLoaded', { id: store.info.id, name: store.info.name });
    ctx.emit('world:changed', { reason: 'load' });
    return true;
  }

  async function loadById(sceneId) {
    const token = ++opToken;
    const record = sceneId ? ctx.service.require('content').scene(sceneId) : null;
    if (!record) {
      ctx.log.warn(sceneId ? `scene "${sceneId}" is not in the content, the world stays empty` : 'no scene to load, the world stays empty');
      store.clearEntities();
      store.info.id = null;
      store.info.name = store.defaultSceneName;
      ctx.emit('world:sceneLoaded', { id: null, name: store.info.name });
      return false;
    }

    let parsed;
    try {
      const res = await globalThis.fetch(record.url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      parsed = sceneParse(await res.json(), { version: store.schemaVersion });
    } catch (error) {
      ctx.log.error(`scene "${sceneId}" could not be read: ${error.message}`);
      return false;
    }
    if (token !== opToken) return false;
    for (const problem of parsed.problems) ctx.log.warn(`scene "${sceneId}": ${problem}`);
    if (!parsed.scene) return false;

    return applyParsed(parsed.scene, { id: sceneId, nameFallback: record.name });
  }

  async function loadData(json, { id = null, name = null } = {}) {
    const parsed = sceneParse(json, { version: store.schemaVersion });
    for (const problem of parsed.problems) ctx.log.warn(`scene data: ${problem}`);
    if (!parsed.scene) return false;
    return applyParsed(parsed.scene, { id, nameFallback: name ?? '' });
  }

  store.loadSceneById = loadById;
  store.loadSceneData = loadData;
  store.resetEmpty    = (name) => {
    opToken += 1;
    store.clearEntities();
    store.hdri?.clear?.();
    store.info.id   = null;
    store.info.name = name || store.defaultSceneName;
    store.shadowFit?.markDirty?.();
    ctx.emit('world:sceneLoaded', { id: null, name: store.info.name });
    ctx.emit('world:changed', { reason: 'new' });
  };

  ctx.scope.add(() => {
    opToken += 1;
    store.loadSceneById = null;
    store.loadSceneData = null;
    store.resetEmpty    = null;
    store.clearEntities();
    store.info.name = null;
    objectDispose(entitiesRoot);
    objectDispose(lightingRoot);
    store.roots = null;
  });

  if (store.info.id) {
    await loadById(store.info.id);
  }
}
