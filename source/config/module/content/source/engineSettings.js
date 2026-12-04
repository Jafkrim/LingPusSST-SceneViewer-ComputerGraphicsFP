// root: folder under content/ this source reads. writable: whether the app may write there (the engine content is read-only).
export default {
  root     : 'engineContent',
  writable : false,
};

export const ui = {
  root     : { type: 'readonly', label: 'Folder' },
  writable : { type: 'readonly', label: 'Writable' },
};
