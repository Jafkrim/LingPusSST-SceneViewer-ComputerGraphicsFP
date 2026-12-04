// keybinds: action -> key codes (KeyboardEvent.code). modeActions: action -> { current mode -> mode to request }.
// lockLoss: current mode -> mode to request when the pointer lock is lost (Esc while playing).
export default {
  keybinds: {
    'move.forward' : ['KeyW', 'ArrowUp'],
    'move.back'    : ['KeyS', 'ArrowDown'],
    'move.left'    : ['KeyA', 'ArrowLeft'],
    'move.right'   : ['KeyD', 'ArrowRight'],
    'move.sprint'  : ['ShiftLeft'],
    'move.jump'    : ['Space'],
    'app.pause'    : ['Escape'],
    'app.play'     : ['KeyP'],
  },
  modeActions: {
    'app.pause': { playing: 'paused' },
    'app.play' : { editing: 'playing' },
  },
  lockLoss: {
    playing: 'paused',
  },
};

export const ui = {
  keybinds: { type: 'keymap', label: 'Keys' },
};
