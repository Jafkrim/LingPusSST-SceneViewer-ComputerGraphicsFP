// seed: entities placed in every new scene (the scene file entity format). Empty list: a blank scene.
export default {
  title          : 'New Scene',
  confirmMessage : 'Create a new scene? Any unsaved progress will be lost.',
  confirmLabel   : 'New Scene',
  defaultName    : 'untitled',
  seed : [
    {
      name      : 'PlayerStart',
      category  : 'playerStart',
      transform : { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      metadata  : {},
    },
  ],
};
