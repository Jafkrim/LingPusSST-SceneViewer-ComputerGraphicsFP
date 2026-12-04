// Loads the scene the host chose (api.store.info.id) and builds one object per entity into api.store.entities.
// Entity builders are the plugins of the host's entity folder (api.store.builder(type)); a builder may be async (a model that has to be fetched). Everything is removed again when the plugin stops.
import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { sceneParse }    from '../lib/sceneParse.js';
import { transformApply } from '../lib/transformKeep.js';
import { Group }         from 'three';

export async function activate(ctx, { scene, store }) {
  const { info, entities } = store;
  const root = new Group();
  root.name = 'entities';
  scene.add(root);

  ctx.scope.add(() => {
    entities.clear();
    info.name = null;
    objectDispose(root);
  });

  const record = info.id ? ctx.service.require('content').scene(info.id) : null;
  if (!record) {
    ctx.log.warn(info.id ? `scene "${info.id}" is not in the content, the world stays empty` : 'no scene to load, the world stays empty');
    return;
  }

  let parsed;
  try {
    const res = await fetch(record.url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    parsed = sceneParse(await res.json(), { version: store.schemaVersion });
  } catch (error) {
    ctx.log.error(`scene "${info.id}" could not be read: ${error.message}`);
    return;
  }
  for (const problem of parsed.problems) ctx.log.warn(`scene "${info.id}": ${problem}`);
  if (!parsed.scene) return;

  info.name = parsed.scene.name;
  const missing = new Set();

  for (const entity of parsed.scene.entities) {
    const type    = entity.asset?.type ?? ctx.settings.get('fallbackAsset');
    const builder = type ? store.builder(type) : null;
    if (type && !builder && !missing.has(type)) { missing.add(type); ctx.log.warn(`no entity builder for asset type "${type}", it is built as an empty node`); }

    const object = (await builder?.build(entity)) ?? new Group();
    object.name  = entity.name;
    transformApply(object, entity.transform);
    root.add(object);
    entities.set(entity.id, { data: entity, object });
  }

  if (![...entities.values()].some(({ data }) => data.category === store.spawnCategory)) {
    ctx.log.warn(`scene "${info.id}" has no "${store.spawnCategory}" entity: the player starts where the camera mode says`);
  }
}
