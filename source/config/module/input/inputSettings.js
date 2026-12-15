// keybinds: action -> key/mouse chord array (KeyboardEvent.code or Mouse0..4, optionally joined with '+').
// exactModifierPrefixes: actions matching these prefixes require exact modifier equality (so Alt+S never also fires S).
// modeActions: action -> { current mode -> mode to request }.
// lockLoss: current mode -> mode to request when pointer lock is lost (Esc while playing).
export default {
  keybinds: {
    'move.forward'          : ['KeyW', 'ArrowUp'],
    'move.back'             : ['KeyS', 'ArrowDown'],
    'move.left'             : ['KeyA', 'ArrowLeft'],
    'move.right'            : ['KeyD', 'ArrowRight'],
    'move.up'               : ['KeyE'],
    'move.down'             : ['KeyQ'],
    'move.sprint'           : ['ShiftLeft'],
    'move.slow'             : ['AltLeft'],
    'move.jump'             : ['Space'],
    'move.crouch'           : ['CapsLock'],
    'interaction.use'       : ['KeyE'],

    'camera.mode.walk'      : ['Digit1'],
    'camera.mode.surveyor'  : ['Digit2'],
    'camera.mode.drone'     : ['Digit3'],

    'view.mode.1'           : ['Digit4'],
    'view.mode.2'           : ['Digit5'],
    'view.mode.3'           : ['Digit6'],
    'view.mode.4'           : ['Digit7'],
    'view.mode.5'           : ['Digit8'],
    'view.mode.6'           : ['Digit9'],

    'camera.fly'            : ['Mouse2'],
    'camera.look'           : ['Mouse2'],
    'camera.orbitModifier'  : ['AltLeft'],
    'camera.orbitRotate'    : ['AltLeft+Mouse0'],
    'camera.orbitPan'       : ['AltLeft+Mouse2'],
    'camera.focus'          : ['KeyF'],
    'camera.zoomIn'         : ['KeyC'],
    'camera.zoomOut'        : ['KeyZ'],
    'camera.zoomReset'      : ['KeyX'],
    'camera.projectionToggle': ['KeyY'],

    'tool.select'           : ['Mouse0'],
    'tool.cancel'           : ['Escape'],

    'gizmo.none'            : ['KeyQ'],
    'gizmo.translate'       : ['KeyW'],
    'gizmo.rotate'          : ['KeyE'],
    'gizmo.scale'           : ['KeyR'],
    'gizmo.toggleSpace'     : ['KeyT'],
    'gizmo.snapGrid'        : ['ControlLeft'],
    'gizmo.duplicate'       : ['ShiftLeft'],

    'selection.additive'    : ['ControlLeft'],
    'selection.range'       : ['ShiftLeft+Mouse0'],

    'scene.new'             : ['AltLeft+KeyN'],
    'scene.load'            : ['AltLeft+KeyO'],
    'scene.save'            : ['AltLeft+KeyS'],
    'scene.saveAs'          : ['AltLeft+ShiftLeft+KeyS'],
    'scene.delete'          : ['Delete'],

    'editor.undo'           : ['ControlLeft+KeyZ'],
    'editor.redo'           : ['ControlLeft+ShiftLeft+KeyZ', 'ControlLeft+KeyY'],
    'editor.toggleHud'      : ['KeyH'],
    'editor.toggleContentBrowser': ['ControlLeft+Space'],
    'editor.dropToGround'   : ['End'],
    'editor.captureScreenshot': ['F12'],
    'editor.piePanels'      : ['Tab'],
    'editor.pieCamera'      : ['Backquote'],

    'app.pause'             : ['Escape'],
    'app.play'              : ['KeyP'],
  },
  exactModifierPrefixes: [
    'gizmo.',
    'scene.',
    'editor.',
    'view.mode.',
    'camera.mode.',
    'camera.projection',
  ],
  modeActions: {
    'app.pause' : { playing: 'paused' },
    'app.play'  : { editing: 'playing' },
  },
  lockLoss: {
    playing: 'paused',
  },
};

export const ui = {
  keybinds: { type: 'keymap', label: 'Keys' },
};
