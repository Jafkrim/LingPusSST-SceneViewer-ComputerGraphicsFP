// Host of the input feature. Plugin folder: device. Provides the "input" service: actions, chords, pointer, wheel, pinch, pointer lock.
// Other modules add keys with input.bind(action, codes); action transitions emit input:action { action, ... } and input:actionUp { action, ... }.
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';
import { comboMatches, isCodeDown, syncModifiersFromEvent } from './lib/chordMatch.js';

const down          = new Set();
const activeActions = new Set();
const bound         = new Set();   // { action, codes } added through input.bind
const pointer       = { x: 0, y: 0, clientX: 0, clientY: 0, width: 1, height: 1, ndcX: 0, ndcY: 0, overUi: false };
let lookX           = 0;
let lookY           = 0;
let wheelX          = 0;
let wheelY          = 0;
let pinchDelta      = 0;
let suspended       = false;
let tracker         = null;

const codesOf = (ctx, action) => [
  ...(ctx.settings.get('keybinds')[action] ?? []),
  ...[...bound].filter((item) => item.action === action).flatMap((item) => item.codes),
];

function evaluate(ctx, triggerCode = null, nativeEvent = null, { emitDown = true } = {}) {
  const keybinds  = ctx.settings.get('keybinds');
  const prefixes  = ctx.settings.get('exactModifierPrefixes') ?? [];
  const modeActs  = ctx.settings.get('modeActions');
  const actions   = new Set([...Object.keys(keybinds), ...[...bound].map((item) => item.action)]);
  const modFlags  = {
    code     : triggerCode,
    ctrlKey  : Boolean(nativeEvent?.ctrlKey  || isCodeDown('ControlLeft', down)),
    altKey   : Boolean(nativeEvent?.altKey   || isCodeDown('AltLeft', down)),
    shiftKey : Boolean(nativeEvent?.shiftKey || isCodeDown('ShiftLeft', down)),
  };

  for (const action of actions) {
    const exact   = prefixes.some((p) => action.startsWith(p));
    const matched = codesOf(ctx, action).some((combo) => comboMatches(combo, down, exact));
    const wasOn   = activeActions.has(action);

    if (matched && !wasOn) {
      activeActions.add(action);
      if (emitDown) {
        ctx.emit('input:action', { action, ...modFlags });
        const target = modeActs[action]?.[ctx.mode.current];
        if (target) ctx.mode.request(target);
      }
    } else if (!matched && wasOn) {
      activeActions.delete(action);
      ctx.emit('input:actionUp', { action, ...modFlags });
    }
  }
}

export default {
  init(ctx) {
    const isDown = (action) => {
      const prefixes = ctx.settings.get('exactModifierPrefixes') ?? [];
      const exact    = prefixes.some((p) => action.startsWith(p));
      return codesOf(ctx, action).some((combo) => comboMatches(combo, down, exact));
    };
    const locker = () => tracker?.entries().find((item) => item.value?.lock)?.value.lock ?? null;
    const cursorHiders = () => (tracker?.entries() ?? []).map((item) => item.value?.setCursorHidden).filter((fn) => typeof fn === 'function');

    ctx.service.provide('input', {
      down    : isDown,
      codeDown: (code) => isCodeDown(code, down),
      bind(action, keys) {
        const item = { action, codes: [...keys] };
        bound.add(item);
        return () => bound.delete(item);
      },
      axis      : (negative, positive) => Number(isDown(positive)) - Number(isDown(negative)),
      pointer   : () => ({ ...pointer }),
      modifiers : () => ({
        ctrl  : isCodeDown('ControlLeft', down),
        alt   : isCodeDown('AltLeft', down),
        shift : isCodeDown('ShiftLeft', down),
        meta  : isCodeDown('MetaLeft', down),
      }),
      look() {
        const out = { x: lookX, y: lookY };
        lookX = lookY = 0;
        return out;
      },
      wheel() {
        const out = { x: wheelX, y: wheelY, pinch: pinchDelta };
        wheelX = wheelY = pinchDelta = 0;
        return out;
      },
      setSuspended(next) {
        const flag = Boolean(next);
        if (suspended === flag) return;
        suspended = flag;
        if (!flag) return;
        down.clear();
        lookX = lookY = wheelX = wheelY = pinchDelta = 0;
        for (const fn of cursorHiders()) fn(false);
        locker()?.release?.();
        evaluate(ctx, null, null, { emitDown: false });
      },
      setCursorHidden(hidden) {
        for (const fn of cursorHiders()) fn(Boolean(hidden));
      },
      get suspended() { return suspended; },
      lock: {
        request : () => locker()?.request(),
        release : () => locker()?.release(),
        get active() { return locker()?.active ?? false; },
      },
    });
  },

  async activate(ctx) {
    down.clear();
    activeActions.clear();
    lookX = lookY = wheelX = wheelY = pinchDelta = 0;

    const api = {
      suspended : () => suspended,
      press(code, event) {
        if (suspended) return;
        if (event && !String(code).startsWith('Mouse')) syncModifiersFromEvent(event, down);
        down.add(code);
        evaluate(ctx, code, event, { emitDown: true });
      },
      release(code, event) {
        if (event && !String(code).startsWith('Mouse')) syncModifiersFromEvent(event, down);
        down.delete(code);
        evaluate(ctx, code, event, { emitDown: false });
      },
      look(dx, dy) { if (!suspended) { lookX += dx; lookY += dy; } },
      wheel(payload, event) {
        if (suspended) return;
        // Synthetic ctrlKey on touchpad pinch is NOT mirrored into held-key state
        if (!payload.isPinch) {
          syncModifiersFromEvent(event, down);
          wheelX += payload.deltaX;
          wheelY += payload.deltaY;
        }
        ctx.emit('input:wheel', payload);
      },
      pinch(delta) {
        if (suspended) return;
        pinchDelta += delta;
        ctx.emit('input:pinch', { delta });
      },
      pointerDown(payload) {
        Object.assign(pointer, payload);
        ctx.emit('input:pointerDown', payload);
      },
      pointerMove(payload, lockedMove) {
        const dx = lockedMove ? lockedMove.dx : payload.x - pointer.x;
        const dy = lockedMove ? lockedMove.dy : payload.y - pointer.y;
        Object.assign(pointer, payload);
        if (dx !== 0 || dy !== 0) {
          ctx.emit('input:pointerMove', { ...payload, dx, dy });
        }
      },
      pointerUp(payload) {
        Object.assign(pointer, payload);
        ctx.emit('input:pointerUp', payload);
      },
      clear() {
        down.clear();
        lookX = lookY = wheelX = wheelY = pinchDelta = 0;
        evaluate(ctx, null, null, { emitDown: false });
      },
    };

    tracker = pluginTrack(ctx, 'device', { api });

    ctx.on('input:lockChanged', ({ locked }) => {
      const target = locked ? null : ctx.settings.get('lockLoss')[ctx.mode.current];
      if (target) ctx.mode.request(target);
    });
    await tracker.start();
  },

  deactivate() {
    suspended = false;
    down.clear();
    activeActions.clear();
    tracker?.clear();
  },
};
