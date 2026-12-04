// Keyboard, mouse and pointer lock. Emits input:click and input:lockChanged on the bus.
export function activate(ctx, api) {
  const target = document.querySelector(ctx.settings.get('lockTarget'));
  if (!target) throw new Error(`lockTarget "${ctx.settings.get('lockTarget')}" is not in the page`);

  const locked = () => document.pointerLockElement === target;
  const listen = (element, type, handler) => {
    element.addEventListener(type, handler);
    ctx.scope.add(() => element.removeEventListener(type, handler));
  };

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
