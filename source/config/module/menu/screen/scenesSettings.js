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
    { title: 'Engine Content', writable: false, empty: 'No scenes yet.' },
    { title: 'User Content',   writable: true,  empty: 'No scenes yet.' },
  ],
};
