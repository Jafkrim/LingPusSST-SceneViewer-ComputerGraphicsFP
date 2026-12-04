// Host of the input feature. Plugin folder: device. Provides the "input" service: actions (from keybinds), look deltas, pointer lock.
// Other modules add keys with input.bind(action, codes) (returns an unbind function); every press of a key bound to an action emits input:action { action }.
// A device plugin receives api = { press(code), release(code), look(dx, dy), clear() } and may return { lock: { request, release, active } }.
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';

const down = new Set();
const bound = new Set();   // { action, codes } added by other modules through input.bind
let lookX   = 0;
let lookY   = 0;
let tracker = null;

// every key code of an action: its keybinds setting plus the keys other modules bound
const codesOf = (ctx, action) => [...(ctx.settings.get('keybinds')[action] ?? []), ...[...bound].filter((item) => item.action === action).flatMap((item) => item.codes)];

export default {
  init(ctx) {
    const codes  = (action) => codesOf(ctx, action);
    const isDown = (action) => codes(action).some((code) => down.has(code));
    const locker = () => tracker?.entries().find((item) => item.value?.lock)?.value.lock ?? null;

    ctx.service.provide('input', {
      down : isDown,
      bind(action, keys) {
        const item = { action, codes: [...keys] };
        bound.add(item);
        return () => bound.delete(item);
      },
      axis : (negative, positive) => Number(isDown(positive)) - Number(isDown(negative)),
      look() {
        const out = { x: lookX, y: lookY };
        lookX = lookY = 0;
        return out;
      },
      lock: {
        request : () => locker()?.request(),
        release : () => locker()?.release(),
        get active() { return locker()?.active ?? false; },
      },
    });
  },

  async activate(ctx) {
    const codes = (action) => codesOf(ctx, action);
    down.clear();
    lookX = lookY = 0;

    // modeActions: { <action>: { <current mode>: <mode to request> } }
    const press = (code) => {
      down.add(code);
      const modeActions = ctx.settings.get('modeActions');
      const actions     = new Set([...Object.keys(ctx.settings.get('keybinds')), ...[...bound].map((item) => item.action)]);

      for (const action of actions) {
        if (!codes(action).includes(code)) continue;
        ctx.emit('input:action', { action });

        const target = modeActions[action]?.[ctx.mode.current];
        if (target) ctx.mode.request(target);
      }
    };
    const api = {
      press,
      release : (code) => down.delete(code),
      look    : (dx, dy) => { lookX += dx; lookY += dy; },
      clear   : () => down.clear(),
    };
    tracker = pluginTrack(ctx, 'device', { api });

    // losing the pointer lock (the browser eats Esc) is how the player leaves play: lockLoss = { <current mode>: <mode to request> }
    ctx.on('input:lockChanged', ({ locked }) => {
      const target = locked ? null : ctx.settings.get('lockLoss')[ctx.mode.current];
      if (target) ctx.mode.request(target);
    });
    await tracker.start();
  },

  deactivate() {
    tracker?.clear();
  },
};
