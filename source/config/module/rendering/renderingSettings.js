// style: file name of the rendering/style plugin that draws. mount: CSS selector of the layer that holds the canvas.
// contextKeys: the settings WebGL fixes when the renderer is made; changing one builds a new renderer after applyDelay ms. Any other setting changes the running renderer.
export default {
  contextKeys     : ['antialias', 'powerPreference'],
  applyDelay      : 150,
  style           : 'pr',
  mount           : '#viewport',
  antialias       : true,
  powerPreference : 'high-performance',
  maxPixelRatio   : 2,
};

export const ui = {
  antialias       : { type: 'checkbox', label: 'Antialias' },
  powerPreference : { type: 'dropdown', label: 'Power preference', options: ['default', 'high-performance', 'low-power'] },
  maxPixelRatio   : { type: 'slider', label: 'Max pixel ratio', min: 1, max: 4, step: 0.25 },
};
