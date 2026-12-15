// Settings for the studio Clay geometry inspection rendering style.
export default {
  toneMapping : 'ACESFilmic',
  exposure    : 0.95,
  shadows     : true,
  clayColor   : '#d6d1c9',
  roughness   : 0.88,
  metalness   : 0.0,
  flatShading : false,
};

export const ui = {
  clayColor   : { type: 'color', label: 'Clay colour' },
  roughness   : { type: 'slider', label: 'Roughness', min: 0.1, max: 1, step: 0.05 },
  flatShading : { type: 'checkbox', label: 'Flat shading' },
  exposure    : { type: 'slider', label: 'Exposure', min: 0.2, max: 3, step: 0.05 },
  shadows     : { type: 'checkbox', label: 'Shadows' },
};
