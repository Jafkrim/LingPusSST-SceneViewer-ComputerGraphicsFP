import { shortcutBlock } from '../lib/shortcutBlock.js';

// Keyboard, mouse and pointer lock. Emits input:click and input:lockChanged on the bus. Also keeps the browser's shortcuts and menus out of the app (shortcutBlock, setting guard).
export function activate(ctx, api) {
  const target = document.querySelector(ctx.settings.get('lockTarget'));
  if (!target) throw new Error(`lockTarget "${ctx.settings.get('lockTarget')}" is not in the page`);

  const locked = () => document.pointerLockElement === target;
  const listen = (element, type, handler, options) => {
    element.addEventListener(type, handler, options);
    ctx.scope.add(() => element.removeEventListener(type, handler, options));
  };

  // The page zoom changes the size of every panel, so while blockZoom is on the ways to zoom from the page are stopped: ctrl/cmd + wheel,
  // ctrl/cmd + a zoomKeys key, a two-finger pinch and the Safari gesture. (The zoom of the browser menu cannot be stopped; the layout then adapts.)
  // The setting is read on every event, so changing it applies at once.
  const zooming = () => ctx.settings.get('blockZoom');
  listen(window,   'wheel',        (event) => { if (zooming() && (event.ctrlKey || event.metaKey)) event.preventDefault(); }, { passive: false });
  listen(window,   'keydown',      (event) => { if (zooming() && (event.ctrlKey || event.metaKey) && ctx.settings.get('zoomKeys').includes(event.key)) event.preventDefault(); });
  listen(window,   'touchmove',    (event) => { if (zooming() && event.touches.length > 1) event.preventDefault(); }, { passive: false });
  for (const type of ['gesturestart', 'gesturechange']) listen(document, type, (event) => { if (zooming()) event.preventDefault(); });

  shortcutBlock({ listen, get: ctx.settings.get, mode: () => ctx.mode.current });

  listen(window,   'keydown', (event) => { if (!event.repeat) api.press(event.code); });
  listen(window,   'keyup',   (event) => api.release(event.code));
  listen(window,   'blur',    () => api.clear());
  listen(document, 'mousemove', (event) => { if (locked()) api.look(event.movementX, event.movementY); });
  listen(document, 'pointerlockchange', () => ctx.emit('input:lockChanged', { locked: locked() }));
  // a refusal is normal (no click yet, or Esc was just pressed): not a warning. A click on the viewport asks again.
  listen(document, 'pointerlockerror',  () => ctx.log.debug('the browser refused the pointer lock'));
  listen(target,   'click', () => ctx.emit('input:click', {}));

  ctx.scope.add(() => { if (locked()) document.exitPointerLock(); });

  return {
    id   : 'keyboardMouse',
    lock : {
      request : () => { if (!locked()) Promise.resolve(target.requestPointerLock()).catch(() => {}); },
      release : () => { if (locked()) document.exitPointerLock(); },
      get active() { return locked(); },
    },
  };
}
