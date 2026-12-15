// defaultPack: pack preselected in the dialog when the open scene is not in a writable pack. defaultSource: source used when a caller names a pack without one.
// namePattern / nameRule: what a scene name may be (the write guard of the dev server has the same rule); "/" makes a folder.
export default {
  defaultPack      : 'lingPusITS',
  defaultSource    : 'engine',
  defaultName      : 'untitled',
  extension        : '.scene.json',
  namePattern      : '^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*$',
  nameRule         : 'A scene name may hold letters, digits, "_" and "-" only; use "/" for a folder.',
  title            : 'Save Scene',
  packLabel        : 'Pack',
  nameLabel        : 'Scene Name',
  saveLabel        : 'Save to Content',
  downloadLabel    : 'Download .scene.json',
  overwriteTitle   : 'Overwrite Scene',
  overwriteMessage : 'The scene "{scene}" exists already. Replace it?',
  overwriteLabel   : 'Overwrite',
  failTitle        : 'Content Save Unavailable',
  failMessage      : 'Download a local file instead?',
};
