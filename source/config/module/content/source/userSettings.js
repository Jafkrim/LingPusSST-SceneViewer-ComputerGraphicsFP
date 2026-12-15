// root: folder under content/ this source reads and writes. writable: whether the app may write there.
// label: name of the source in the save dialog. notice: text shown in the save dialog when a pack of this source is a target ('' for none).
export default {
  root     : 'userContent',
  writable : true,
  label    : 'User content',
  notice   : '',
};

export const ui = {
  root     : { type: 'readonly', label: 'Folder' },
  writable : { type: 'readonly', label: 'Writable' },
  label    : { type: 'readonly', label: 'Label' },
  notice   : { type: 'readonly', label: 'Save notice' },
};
