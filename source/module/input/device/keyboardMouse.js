import { shortcutBlock } from '../lib/shortcutBlock.js';

// Keyboard, mouse, pointer coordinates, wheel, pinch, and pointer lock.
// Emits input:click and input:lockChanged directly, and pushes raw states through `api` so input/module.js evaluates chords/events.
export function activate(ctx, api) {
  const target = document.querySelector(ctx.settings.get('lockTarget'));
  if (!target) throw new Error(`lockTarget "${ctx.settings.get('lockTarget')}" is not in the page`);

  const locked = () => document.pointerLockElement === target;
  const listen = (element, type, handler, options) => {
    element.addEventListener(type, handler, options);
    ctx.scope.add(() => element.removeEventListener(type, handler, options));
  };

  const typing = (event) => {
    const node = event.target;
    const el   = node?.nodeType === 1 ? node : node?.parentElement;
    return Boolean(el?.closest?.(ctx.settings.get('guard').typing));
  };

  const overInteractive = (node) => {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el || el === target || el === document.body || el === document.documentElement) return false;
    return Boolean(el.closest?.(ctx.settings.get('interactiveSelector')));
  };

  const pointerPayload = (event) => {
    const rect   = target.getBoundingClientRect();
    const width  = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const x      = (event.clientX ?? 0) - rect.left;
    const y      = (event.clientY ?? 0) - rect.top;
    return {
      x,
      y,
      clientX  : event.clientX ?? 0,
      clientY  : event.clientY ?? 0,
      width,
      height,
      ndcX     : (x / width) * 2 - 1,
      ndcY     : -(y / height) * 2 + 1,
      button   : event.button ?? 0,
      ctrlKey  : Boolean(event.ctrlKey),
      altKey   : Boolean(event.altKey),
      shiftKey : Boolean(event.shiftKey),
      metaKey  : Boolean(event.metaKey),
      overUi   : overInteractive(event.target),
    };
  };

  // Native zoom suppression: ctrl+wheel, ctrl+zoomKeys, pinch
  const zooming = () => ctx.settings.get('blockZoom');
  let lastPinchDist = null;
  const activeTouches = new Map();

  listen(window, 'wheel', (event) => {
    const isPinch = event.ctrlKey || event.metaKey;
    if (zooming() && isPinch) event.preventDefault();
    if (api.suspended() || overInteractive(event.target)) return;
    if (!isPinch) event.preventDefault();
    api.wheel({
      deltaX   : event.deltaX,
      deltaY   : event.deltaY,
      ctrlKey  : Boolean(event.ctrlKey),
      altKey   : Boolean(event.altKey),
      shiftKey : Boolean(event.shiftKey),
      metaKey  : Boolean(event.metaKey),
      isPinch,
    }, event);
  }, { passive: false, capture: true });

  listen(window, 'keydown', (event) => {
    if (zooming() && (event.ctrlKey || event.metaKey) && ctx.settings.get('zoomKeys').includes(event.key)) {
      event.preventDefault();
    }
  });
  listen(window, 'touchmove', (event) => {
    if (zooming() && event.touches.length > 1) event.preventDefault();
  }, { passive: false });
  for (const type of ['gesturestart', 'gesturechange']) {
    listen(document, type, (event) => { if (zooming()) event.preventDefault(); });
  }

  shortcutBlock({ listen, get: ctx.settings.get, mode: () => ctx.mode.current });

  listen(window, 'keydown', (event) => {
    if (api.suspended()) return;
    if (typing(event)) {
      if (event.code === 'Escape') api.press(event.code, event);
      return;
    }
    if (!event.repeat) api.press(event.code, event);
  });

  listen(window, 'keyup', (event) => {
    if (api.suspended()) return;
    api.release(event.code, event);
  });

  listen(window, 'pointerdown', (event) => {
    if (api.suspended()) return;
    const payload = pointerPayload(event);
    api.pointerDown(payload, event);
    if (!payload.overUi) api.press(`Mouse${event.button}`, event);
  }, { capture: true });

  listen(window, 'pointermove', (event) => {
    if (api.suspended()) return;
    if (event.pointerType === 'touch' && activeTouches.has(event.pointerId)) {
      activeTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activeTouches.size === 2) {
        const [p1, p2] = [...activeTouches.values()];
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (lastPinchDist !== null) api.pinch(dist - lastPinchDist);
        lastPinchDist = dist;
        return;
      }
    }
    const payload = pointerPayload(event);
    const moveDx = event.movementX || 0;
    const moveDy = event.movementY || 0;
    if (!locked() && (event.buttons & 5) !== 0 && !payload.overUi && (moveDx !== 0 || moveDy !== 0)) {
      api.look(moveDx, moveDy);
    }
    api.pointerMove(payload, locked() ? { dx: moveDx, dy: moveDy } : null);
  });

  const endPointer = (event) => {
    activeTouches.delete(event.pointerId);
    if (activeTouches.size < 2) lastPinchDist = null;
    if (api.suspended()) return;
    api.release(`Mouse${event.button}`, event);
    api.pointerUp(pointerPayload(event), event);
  };
  listen(window, 'pointerdown', (event) => {
    if (event.pointerType === 'touch') {
      activeTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activeTouches.size < 2) lastPinchDist = null;
    }
  });
  listen(window, 'pointerup', endPointer, { capture: true });
  listen(window, 'pointercancel', endPointer, { capture: true });
  listen(target, 'contextmenu', (event) => {
    if (!api.suspended() && !overInteractive(event.target)) event.preventDefault();
  });

  listen(window, 'blur', () => api.clear());
  listen(document, 'mousemove', (event) => {
    if (!api.suspended() && locked()) api.look(event.movementX || 0, event.movementY || 0);
  });
  listen(document, 'pointerlockchange', () => ctx.emit('input:lockChanged', { locked: locked() }));
  listen(document, 'pointerlockerror',  () => ctx.log.debug('the browser refused the pointer lock'));
  listen(target,   'click', (event) => {
    if (!api.suspended()) ctx.emit('input:click', pointerPayload(event));
  });

  ctx.scope.add(() => {
    target.style.cursor = '';
    if (locked()) document.exitPointerLock();
  });

  return {
    id   : 'keyboardMouse',
    setCursorHidden : (hidden) => { target.style.cursor = hidden ? 'none' : ''; },
    lock : {
      request : () => { if (!locked() && !api.suspended()) Promise.resolve(target.requestPointerLock()).catch(() => {}); },
      release : () => { if (locked()) document.exitPointerLock(); },
      get active() { return locked(); },
    },
  };
}
