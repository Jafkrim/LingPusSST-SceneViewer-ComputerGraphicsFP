// lockTarget: CSS selector of the element that holds the pointer lock (the viewport layer in index.html).
// blockZoom: stop the ways to zoom the page from the page itself (ctrl + wheel, ctrl + a zoomKeys key, pinch), so the layout keeps its size.
// zoomKeys: KeyboardEvent.key values that zoom when pressed with ctrl or cmd.
// blockShortcuts: master switch of the guard below (off: the browser behaves as on any page).
// guard (what the browser may not do while the app is in use; text fields keep their normal behaviour):
//   contextMenu: stop the right-click menu. mouseButtons: MouseEvent.button values whose browser action is stopped (1 middle = auto-scroll and paste, 3 back, 4 forward).
//   drag: stop text selection and dragging of pictures.
//   modified: stop every key with Ctrl, Alt or Cmd held (Ctrl + S, Ctrl + P, Alt + Left, ...), except the combos in `allow`.
//   allow: combos that still work, as <ctrl+alt+shift+meta>+<KeyboardEvent.code>; the defaults keep reload and the developer tools for the team (empty it for a release).
//   keys: KeyboardEvent.code values stopped in every mode (help, find, caret browsing, the menu key). quietKeys: keys stopped on press and on release (Alt opens the menu bar on release).
//   playModes: the app modes that get playKeys on top (scroll, focus and button keys have no use there; in the menu they keep working, so the buttons can be used from the keyboard).
//   typing: CSS selector of the elements a person types into; the guard leaves events on them alone.
export default {
  lockTarget      : '#viewport',
  blockZoom       : true,
  zoomKeys        : ['+', '-', '=', '_', '0'],
  blockShortcuts  : true,
  guard: {
    contextMenu  : true,
    mouseButtons : [1, 3, 4],
    drag         : true,
    modified     : true,
    allow        : ['ctrl+KeyR', 'ctrl+shift+KeyR', 'ctrl+shift+KeyI', 'ctrl+shift+KeyJ', 'ctrl+shift+KeyC', 'meta+KeyR', 'meta+shift+KeyR', 'meta+alt+KeyI', 'meta+alt+KeyJ', 'meta+alt+KeyC'],
    keys         : ['F1', 'F3', 'F6', 'F7', 'F10', 'ContextMenu'],
    quietKeys    : ['AltLeft', 'AltRight'],
    playModes    : ['playing', 'editing'],
    playKeys     : ['Space', 'Tab', 'Enter', 'Backspace', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
    typing       : 'input, textarea, select, [contenteditable="true"]',
  },
};

export const ui = {
  blockZoom      : { type: 'checkbox', label: 'Block page zoom and pinch' },
  blockShortcuts : { type: 'checkbox', label: 'Block browser shortcuts and menus' },
};
