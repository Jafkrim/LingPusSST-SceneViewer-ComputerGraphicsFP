// style: file name of the rendering/style plugin that draws. mount: CSS selector of the layer that holds the canvas.
export default {
  style           : 'pr',
  mount           : '#viewport',
  antialias       : true,
  powerPreference : 'high-performance',
  maxPixelRatio   : 2,
};

// restart: true marks a setting the module reads only when it starts.
export const ui = {
  antialias       : { type: 'checkbox', label: 'Antialias', restart: true },
  powerPreference : { type: 'dropdown', label: 'Power preference', options: ['default', 'high-performance', 'low-power'], restart: true },
  maxPixelRatio   : { type: 'slider', label: 'Max pixel ratio', min: 1, max: 4, step: 0.25, restart: true },
};
