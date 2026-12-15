// Host settings for the rendering feature.
export default {
  contextKeys         : ['antialias', 'powerPreference'],
  applyDelay          : 150,
  style               : 'pr',
  viewMode            : 'lit',
  mount               : '#viewport',
  antialias           : true,
  powerPreference     : 'high-performance',
  maxPixelRatio       : 2,
  reversedZ           : false,
  shadowsEnabled      : true,
  shadowType          : 'pcfSoft',
  maxPendingGpuQueries: 8,
};

export const ui = {
  style           : { type: 'dropdown', label: 'Rendering style', options: ['pr', 'toon', 'clay'] },
  reversedZ       : { type: 'checkbox', label: 'Reversed-Z depth buffer' },
  shadowsEnabled  : { type: 'checkbox', label: 'Enable shadows' },
  shadowType      : { type: 'dropdown', label: 'Shadow map type', options: ['basic', 'pcf', 'pcfSoft', 'vsm'] },
  antialias       : { type: 'checkbox', label: 'Antialias' },
  powerPreference : { type: 'dropdown', label: 'Power preference', options: ['default', 'high-performance', 'low-power'] },
  maxPixelRatio   : { type: 'slider', label: 'Max pixel ratio', min: 1, max: 4, step: 0.25 },
};
