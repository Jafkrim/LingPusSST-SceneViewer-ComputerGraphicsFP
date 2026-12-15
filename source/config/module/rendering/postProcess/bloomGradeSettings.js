// Settings for the screen-space Bloom & Color Grading post-process plugin.
export default {
  bloomEnabled     : false,
  bloomThreshold   : 0.95,
  bloomStrength    : 0.15,
  bloomRadius      : 2.0,
  blurScale        : 0.5,
  vignetteEnabled  : true,
  vignetteStrength : 0.22,
  vignetteSoftness : 0.55,
  saturation       : 1.0,
  contrast         : 1.0,
};

export const ui = {
  bloomEnabled     : { type: 'checkbox', label: 'Enable bloom' },
  bloomThreshold   : { type: 'slider', label: 'Bloom threshold', min: 0.1, max: 1.5, step: 0.05 },
  bloomStrength    : { type: 'slider', label: 'Bloom strength', min: 0, max: 2, step: 0.05 },
  bloomRadius      : { type: 'slider', label: 'Bloom radius', min: 0.5, max: 5, step: 0.25 },
  vignetteEnabled  : { type: 'checkbox', label: 'Enable vignette' },
  vignetteStrength : { type: 'slider', label: 'Vignette strength', min: 0, max: 1, step: 0.02 },
  vignetteSoftness : { type: 'slider', label: 'Vignette softness', min: 0.1, max: 1, step: 0.05 },
  saturation       : { type: 'slider', label: 'Saturation', min: 0, max: 2, step: 0.05 },
  contrast         : { type: 'slider', label: 'Contrast', min: 0.5, max: 1.8, step: 0.05 },
};
