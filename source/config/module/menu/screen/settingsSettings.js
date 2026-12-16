// The settings screen is built from the ui descriptions of all settings files (see docs/pluginReference.md, section Settings File Format).
// idSeparator: splits a settings id into the parts that become nested sections (camera.walk -> Camera, with Walk inside it; the same separator the module scanner uses).
// panelSize: width variant of the panel (normal, narrow, wide). restartMark: added to the label of a setting that is read only at start.
export default {
  title       : 'Settings',
  backLabel   : 'Back',
  resetLabel  : 'Reset section',
  restartMark : ' (reload needed)',
  idSeparator : '.',
  panelSize   : 'normal',
};
