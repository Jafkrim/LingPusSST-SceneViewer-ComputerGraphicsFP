// Settings for the centered player HUD crosshair.
export default {
  visible   : true,
  size      : 14,
  thickness : 2,
  dotSize   : 3,
  opacity   : 0.85,
};

export const ui = {
  visible   : { type: 'checkbox', label: 'Show crosshair' },
  size      : { type: 'slider', label: 'Crosshair size (px)', min: 6, max: 32, step: 1 },
  thickness : { type: 'slider', label: 'Line thickness (px)', min: 1, max: 4, step: 1 },
  opacity   : { type: 'slider', label: 'Opacity', min: 0.1, max: 1, step: 0.05 },
};
