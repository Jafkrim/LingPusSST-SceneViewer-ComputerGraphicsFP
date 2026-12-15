export default {
  title  : 'Light',
  fields : {
    intensity : { label: 'Intensity',      step: 0.1,  precision: 2, min: 0 },
    distance  : { label: 'Range (m)',      step: 0.5,  precision: 2, min: 0 },
    coneAngle : { label: 'Cone Angle (°)', step: 0.5,  precision: 2, min: 1, max: 89 },
    penumbra  : { label: 'Penumbra',       step: 0.02, precision: 2, min: 0, max: 1 },
    width     : { label: 'Width (m)',      step: 0.1,  precision: 2, min: 0.05 },
    height    : { label: 'Height (m)',     step: 0.1,  precision: 2, min: 0.05 },
  },
};
