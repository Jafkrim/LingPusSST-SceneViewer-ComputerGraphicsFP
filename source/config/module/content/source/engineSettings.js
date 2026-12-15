// root: folder under content/ this source reads. writable: whether the app may write there. The write guard reads this file
// from the project, not from saved/config, so only this value decides.
// label: name of the source in the save dialog. notice: text shown in the save dialog when a pack of this source is a target ('' for none).
// engineContent is committed to git: the dev team builds the shared scenes here with the editor. Set writable to false for a release.
export default {
  root     : 'engineContent',
  writable : true,
  label    : 'Engine content',
  notice   : 'Engine content is tracked in git: commit the saved scene file.',
};

export const ui = {
  root     : { type: 'readonly', label: 'Folder' },
  writable : { type: 'readonly', label: 'Writable' },
  label    : { type: 'readonly', label: 'Label' },
  notice   : { type: 'readonly', label: 'Save notice' },
};
