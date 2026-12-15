// lockTarget: CSS selector of the element that holds the pointer lock (the viewport layer in index.html).
// blockZoom: stop page zoom (ctrl+wheel, ctrl+zoomKeys, pinch) so layout stays constant.
// interactiveSelector: CSS selector of UI controls where viewport mouse/wheel/drag input is ignored.
export default {
  lockTarget          : '#viewport',
  blockZoom           : true,
  zoomKeys            : ['+', '-', '=', '_', '0'],
  blockShortcuts      : true,
  interactiveSelector : '[data-lp-interactive], .lp-dock-top, .lp-dock-right, .lp-dock-bottom, .lp-tb-menu, .lp-scrub, .lp-stats, .lp-axis-gizmo, .lp-modal-backdrop, .lp-pie, input, textarea, select, button, a, [contenteditable="true"]',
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
