// mount: CSS selector of the layer popups are shown in. closeOnModeChange: close every open popup when the app mode changes.
export default {
  mount             : '#popup',
  closeOnModeChange : true,
};

export const ui = {
  closeOnModeChange : { type: 'checkbox', label: 'Close popups on mode change' },
};
