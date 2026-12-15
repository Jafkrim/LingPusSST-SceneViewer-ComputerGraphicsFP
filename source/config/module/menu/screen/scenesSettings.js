// title, backLabel: texts of the scene list. mode: the app mode a chosen scene is opened in. sceneParam: the mode parameter that carries
// the scene id (the same name the world host reads, setting sceneParam of world).
// panelSize: width variant of the panel (normal, narrow, wide).
// shelves: one row of cards each, first = top row and first in the single row. source: id of the content source whose scenes the row shows
// (config/module/content/source/<id>Settings.js). empty: the text in the card-shaped box of a row with no scene.
export default {
  title      : 'Open scene',
  backLabel  : 'Back',
  mode       : 'playing',
  sceneParam : 'scene',
  panelSize  : 'wide',
  shelves    : [
    { title: 'Engine Content', source: 'engine', empty: 'No scenes yet.' },
    { title: 'User Content',   source: 'user',    empty: 'No scenes yet.' },
  ],
};
