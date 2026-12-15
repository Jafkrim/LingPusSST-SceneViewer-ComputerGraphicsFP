// Host of the interaction feature. Plugin folder: action (one file per thing that can happen: info, teleport, toggleLight, toggleVisibility).
// An action plugin receives api = {} and returns { run(target, params) }; the id of an action is its file name.
// Provides the "interaction" service: actions(), has(id), focused(), and run(id, target, params), which
// resolves { ok: true, result } or { ok: false, reason } and never throws.
// Emits interaction:focusChanged { target } when the player's look-at target changes, and interaction:ran after every run.
import { callSafe }       from '../../shared/plugin/callSafe.js';
import { pluginTrack }    from '../../shared/plugin/pluginTrack.js';
import { findLookTarget } from './lib/raycastTarget.js';

let hostCtx = null;
let tracker = null;
let focused = null;

const live = () => (tracker?.entries() ?? []).filter(({ value }) => typeof value?.run === 'function');

function sameTarget(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.entityId === b.entityId && a.action === b.action && a.prompt === b.prompt;
}

function setFocused(ctx, next) {
  if (sameTarget(focused, next)) return;
  focused = next;
  ctx.emit('interaction:focusChanged', { target: focused ? { ...focused } : null });
}

export default {
  init(ctx) {
    hostCtx = ctx;
    ctx.service.provide('interaction', {
      actions : () => live().map(({ handle }) => handle.file),
      has     : (id) => live().some(({ handle }) => handle.file === id),
      focused : () => (focused ? { ...focused } : null),

      async run(id, target = null, params = {}) {
        const found = live().find(({ handle }) => handle.file === id);
        if (!found) return { ok: false, reason: `no action "${id}" in mode "${ctx.mode.current}"` };

        const out = await callSafe(() => found.value.run(target, params), { log: ctx.log, name: `action "${id}"` });
        ctx.emit('interaction:ran', { action: id, target, params, ok: out.ok });
        return out;
      },
    });
  },

  async activate(ctx) {
    hostCtx = ctx;
    focused = null;
    tracker = pluginTrack(ctx, 'action');
    await tracker.start();

    ctx.on('input:action', ({ action }) => {
      if (action !== ctx.settings.get('useAction')) return;
      const input = ctx.service.get('input');
      if (input?.suspended) return;
      if (!focused) return;
      const svc = ctx.service.get('interaction');
      if (!svc?.has(focused.action)) return;
      svc.run(focused.action, focused.entityId, focused.params);
    });

    ctx.on('world:sceneLoaded', () => setFocused(ctx, null));
    ctx.scope.add(() => setFocused(ctx, null));
  },

  update(frame) {
    tracker?.update(frame);
    if (!hostCtx) return;

    const input = hostCtx.service.get('input');
    if (input?.suspended) {
      setFocused(hostCtx, null);
      return;
    }

    const world  = hostCtx.service.get('world');
    const camera = hostCtx.service.get('camera')?.object;
    if (!world || !camera) {
      setFocused(hostCtx, null);
      return;
    }

    const hit = findLookTarget(world, camera, {
      maxDistance     : hostCtx.settings.get('maxDistance'),
      lightPickRadius : hostCtx.settings.get('lightPickRadius'),
      defaultPrompt   : hostCtx.settings.get('defaultPrompt'),
    });
    const svc = hostCtx.service.get('interaction');
    setFocused(hostCtx, hit && svc?.has(hit.action) ? hit : null);
  },

  deactivate() {
    focused = null;
    tracker?.clear();
  },
};
