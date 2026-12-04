// Keeps the browser's own reactions out of the app: the right-click menu, the middle-click scroll, the mouse back/forward buttons, text selection and
// dragging, and the keys that do something in the page (Alt opens the menu bar, Tab moves the focus, Space and the arrows scroll, F1 opens help, Ctrl + S saves the page, ...).
// Every rule is the setting `guard` of the keyboardMouse device and is read on every event, so a change applies at once.
// Keys the page cannot stop at all (Ctrl + W, Ctrl + T, Ctrl + N, Alt + F4, the system keys) are the unload guard's job (see the core), not this file's.
// listen(element, type, handler, options): the device's own listener helper (ends with its scope). get(key): the device's settings. mode(): the current app mode.
export function shortcutBlock({ listen, get, mode }) {
  const guard = () => get('guard');
  const on    = () => get('blockShortcuts');

  // what the person types into (settings fields, key capture) keeps its normal behaviour
  const typing = (event) => {
    const node    = event.target;
    const element = node?.nodeType === 1 ? node : node?.parentElement;
    return Boolean(element?.closest?.(guard().typing));
  };
  const combo = (event) => [event.ctrlKey && 'ctrl', event.altKey && 'alt', event.shiftKey && 'shift', event.metaKey && 'meta', event.code].filter(Boolean).join('+');
  const stop  = (event) => event.preventDefault();

  listen(window, 'keydown', (event) => {
    if (!on() || typing(event)) return;

    const rules = guard();
    if (rules.allow.includes(combo(event))) return;
    // zoom keys belong to the zoom setting (blockZoom), not to this guard
    if (!get('blockZoom') && (event.ctrlKey || event.metaKey) && get('zoomKeys').includes(event.key)) return;

    const modified = event.ctrlKey || event.altKey || event.metaKey;
    const playing  = rules.playModes.includes(mode());
    if ((rules.modified && modified) || rules.keys.includes(event.code) || rules.quietKeys.includes(event.code) || (playing && rules.playKeys.includes(event.code))) stop(event);
  });

  // Alt alone opens the menu bar when it is released
  listen(window, 'keyup', (event) => {
    if (on() && !typing(event) && guard().quietKeys.includes(event.code)) stop(event);
  });

  listen(window, 'contextmenu', (event) => {
    if (on() && guard().contextMenu && !typing(event)) stop(event);
  });

  for (const type of ['mousedown', 'mouseup', 'auxclick']) {
    listen(window, type, (event) => {
      if (on() && guard().mouseButtons.includes(event.button) && !typing(event)) stop(event);
    });
  }

  for (const type of ['dragstart', 'selectstart']) {
    listen(document, type, (event) => {
      if (on() && guard().drag && !typing(event)) stop(event);
    });
  }
}
