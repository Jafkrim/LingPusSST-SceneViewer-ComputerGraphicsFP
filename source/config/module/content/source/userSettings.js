// root: folder under content/ this source reads and writes. writable: whether the app may write there.
export default {
  root     : 'userContent',
  writable : true,
};

export const ui = {
  root     : { type: 'readonly', label: 'Folder' },
  writable : { type: 'readonly', label: 'Writable' },
};
