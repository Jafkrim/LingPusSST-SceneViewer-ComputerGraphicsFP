// items: { label, mode } requests that app mode, { label, screen } shows that menu screen, { label, close: true, screen } tries to close the tab, then shows that screen.
// panelSize: width variant of the panel (normal, narrow, wide).
export default {
  panelSize : 'narrow',
  title : "LingPusSST's Scene Viewer",
  items : [
    { label: 'Play',     screen: 'scenes' },
    { label: 'Settings', screen: 'settings' },
    { label: 'Exit',     close: true, screen: 'closed' },
  ],
};
