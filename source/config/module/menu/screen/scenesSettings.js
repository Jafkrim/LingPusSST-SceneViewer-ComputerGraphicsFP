// title, backLabel: texts of the scene list. mode: the app mode a chosen scene is opened in. sceneParam: the mode parameter that carries
// the scene id (the same name the world host reads, setting sceneParam of world).
// panelSize: width variant of the panel (normal, narrow, wide).
// shelves: one row of cards each, first = top row and first in the single row. writable: the scenes of a writable (true) or read-only (false)
// content source. empty: the text in the card-shaped box of a row with no scene.
export default {
  title      : 'Open scene',
  backLabel  : 'Back',
  mode       : 'playing',
  sceneParam : 'scene',
  panelSize  : 'wide',
  shelves    : [
    { title: 'Built-in', writable: false, empty: 'This is empty' },
    { title: 'Yours',    writable: true,  empty: 'This is empty. Scenes you save from the editor appear here.' },
  ],
};
