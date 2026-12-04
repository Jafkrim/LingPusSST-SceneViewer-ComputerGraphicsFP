// items: { label, mode } requests that app mode, { label, screen } shows that menu screen, { label, close: true, screen } tries to close the tab, then shows that screen.
export default {
  title : "LingPusSST's Scene Viewer",
  items : [
    { label: 'Play',     mode: 'playing' },
    { label: 'Settings', screen: 'settings' },
    { label: 'Exit',     close: true, screen: 'closed' },
  ],
};
