// preset: file name of the theme/preset plugin that applies.
// fitScale: shrink the interface when the window is smaller than the size it is made for (a zoomed page, a small window, a phone), so a panel keeps the
// layout it has in a normal window. referenceWidth, referenceHeight: that size, in CSS pixels. The scale is the window over that size, never above 1 and never below minScale.
export default {
  preset          : 'dark',
  fitScale        : true,
  referenceWidth  : 960,
  referenceHeight : 540,
  minScale        : 0.25,
  zoomBaseline    : 1,
  zoomMin         : 0.25,
  zoomMax         : 5,
};

// zoomBaseline: the device pixel ratio at 100% browser zoom (1 on a normal screen, 2 on many high-density screens). zoomMin, zoomMax: the browser zoom
// range the interface compensates (25% to 500%).

// options: { plugins: { host, kind } } lists the plugin files of that folder, so a new preset file shows up by itself.
export const ui = {
  preset          : { type: 'dropdown', label: 'Theme', options: { plugins: { host: 'theme', kind: 'preset' } } },
  fitScale        : { type: 'checkbox', label: 'Fit the interface to small windows and zoom' },
  referenceWidth  : { type: 'number', label: 'Interface width (px)', min: 320, max: 3840, step: 10 },
  referenceHeight : { type: 'number', label: 'Interface height (px)', min: 240, max: 2160, step: 10 },
  minScale        : { type: 'slider', label: 'Smallest scale', min: 0.1, max: 1, step: 0.05 },
  zoomBaseline    : { type: 'number', label: 'Pixel ratio at 100% zoom', min: 0.5, max: 4, step: 0.25 },
};
