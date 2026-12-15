export default {
  title                 : 'Toolbar',
  presetDragThresholdPx : 5,
  fileMenu : [
    { label: 'New Scene',        shortcut: 'Alt+N',       command: 'newScene' },
    { label: 'Load Scene',       shortcut: 'Alt+O',       command: 'loadScene' },
    { label: 'Save Scene',       shortcut: 'Alt+S',       command: 'saveScene' },
    { label: 'Save Scene As',    shortcut: 'Alt+Shift+S', command: 'saveScene', params: { dialog: true } },
    { label: 'Undo',             shortcut: 'Ctrl+Z',      command: 'undo' },
    { label: 'Redo',             shortcut: 'Ctrl+Shift+Z', command: 'redo' },
  ],
  presetMenus : [
    { kind: 'light', label: '+ Light', title: 'Add Light (Click to spawn at origin or Drag to place)' },
    { kind: 'shape', label: '+ Shape', title: 'Add Basic Shape (Click to spawn at origin or Drag to place)' },
  ],
  fovStep               : 1,
  fovPrecision          : 1,
  nearStep              : 0.01,
  nearPrecision         : 3,
  farStep               : 10,
  farPrecision          : 0,
  infiniteThreshold     : 1000000,
};
