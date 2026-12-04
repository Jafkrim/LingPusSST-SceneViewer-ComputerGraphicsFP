// Host of the interaction feature. Plugin folder: action (one file per thing that can happen: info, toggle, teleport, sound).
// An action plugin receives api = {} and returns { run(target, params) }; the id of an action is its file name.
// Provides the "interaction" service: actions() lists the ids that run in this mode, has(id), and run(id, target, params), which
// resolves { ok: true, result } or { ok: false, reason } and never throws. Emits interaction:ran { action, target, params, ok } after every run.
import { callSafe }    from '../../shared/plugin/callSafe.js';
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';

let tracker = null;

const live = () => (tracker?.entries() ?? []).filter(({ value }) => typeof value?.run === 'function');

export default {
  init(ctx) {
    ctx.service.provide('interaction', {
      actions: () => live().map(({ handle }) => handle.file),
      has    : (id) => live().some(({ handle }) => handle.file === id),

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
    tracker = pluginTrack(ctx, 'action');
    await tracker.start();
  },

  update(frame) {
    tracker?.update(frame);
  },

  deactivate() {
    tracker?.clear();
  },
};
