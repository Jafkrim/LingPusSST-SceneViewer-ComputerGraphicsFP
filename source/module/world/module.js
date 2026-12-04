// Host of the world feature. Plugin folders: entity (one builder per asset type), collider (one per way to turn an object into collision shapes),
// system (scene load and save, spatial), environment (optional drop-ins).
// Owns the one three.js Scene and provides the "world" and "spatial" services. A world plugin receives api = { scene, store } and cleans up through ctx.scope.
//   store.info          { id, name }: the scene id the host chose for this run and the name written in the file (null until loaded)
//   store.entities      Map entity id -> { data, object }: filled by the scene load
//   store.builder(type) the { build(entity) } value of the entity plugin named `type`, or null
//   store.collider(name) the { shapes(object) } value of the collider plugin named `name`, or null
//   store.solids        the solid set (lib/solidSet.js): store.solids.add(object, colliderName, owner) makes an object collide and returns remove()
//   store.schemaVersion, store.spawnCategory   from the settings
// Settings apply at once: when a setting of a plugin of this host changes, that plugin is stopped and started again with the new values, together
// with the plugins built from it (setting restartAlso: plugin kind or id -> the kinds or ids that follow it). Changes that arrive together
// (a slider, a reset) are joined after restartDelay ms. A plugin listed in inPlace reads its settings when it is used and is left running.
// The scene id is <pack id>:<scene name>. It comes from the mode params (setting sceneParam), else the default scene of the setting defaultPack.
// World service: scene, sceneId(), sceneName(), entities(), entity(id), spawn() -> { position, yaw } | null, serialize() -> scene object | null.
// Spatial service (the questions about what is solid; positions are { x, y, z }): raycast(origin, direction, far), groundAt(origin, distance),
// pushOut(position, { radius, low, high }), empty(), stats(). It answers from the solids that exist now, so it is safe to call whatever the app mode.
import { pluginTrack }    from '../../shared/plugin/pluginTrack.js';
import { solidSetCreate } from './lib/solidSet.js';
import { Scene, Vector3 } from 'three';

let scene   = null;
let tracker = null;
let store   = null;
let solids  = null;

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

// the handles of the plugins of this host that are on show, in activation order
const handlesOf = (ctx) => ctx.settings.get('kinds').flatMap((kind) => ctx.plugins(kind));

// does `rule` (a plugin kind or a plugin id) name this handle?
const named = (rule, handle) => rule === handle.id || rule === handle.kind;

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

    // stopped last-first, started again in order by the tracker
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

export default {
  init(ctx) {
    scene  = new Scene();
    solids = solidSetCreate({
      shapes     : (name, object) => store.collider(name)?.shapes(object) ?? null,
      warn       : (text) => ctx.log.warn(text),
      slack      : () => ctx.settings.get('pushSlack'),
      iterations : () => ctx.settings.get('pushIterations'),
      backfaces  : () => ctx.settings.get('rayBackfaces'),
    });
    store = {
      solids,
      info    : { id: null, name: null },
      entities: new Map(),
      builder : (type) => tracker?.entries().find(({ handle, value }) => handle.kind === 'entity' && handle.file === type && typeof value?.build === 'function')?.value ?? null,
      collider: (name) => tracker?.entries().find(({ handle, value }) => handle.kind === 'collider' && handle.file === name && typeof value?.shapes === 'function')?.value ?? null,
      get schemaVersion() { return ctx.settings.get('schemaVersion'); },
      get spawnCategory() { return ctx.settings.get('spawnCategory'); },
    };

    ctx.service.provide('world', {
      scene,
      sceneId   : () => store.info.id,
      sceneName : () => store.info.name,
      entities  : () => [...store.entities.values()],
      entity    : (id) => store.entities.get(id) ?? null,

      spawn() {
        const found = [...store.entities.values()].find(({ data }) => data.category === store.spawnCategory);
        if (!found) return null;

        found.object.getWorldPosition(here);
        return { position: { x: here.x, y: here.y, z: here.z }, yaw: found.object.rotation.y };
      },

      serialize: () => tracker?.entries().find(({ value }) => typeof value?.serialize === 'function')?.value.serialize() ?? null,
    });

    ctx.service.provide('spatial', {
      raycast : (origin, direction, far) => solids.raycast(origin, direction, far),
      groundAt: (origin, distance) => solids.groundAt(origin, distance),
      pushOut : (position, body) => solids.pushOut(position, body),
      empty   : () => solids.empty(),
      stats   : () => solids.stats(),
    });
  },

  async activate(ctx) {
    store.info.id = sceneChoose(ctx);
    tracker = pluginTrack(ctx, ctx.settings.get('kinds'), { api: { scene, store } });
    await tracker.start();
    restartWatch(ctx);
  },

  update(frame) {
    tracker?.update(frame);
  },

  deactivate() {
    tracker?.clear();
    solids?.clear();
  },

  dispose() {
    scene?.clear();
  },
};
