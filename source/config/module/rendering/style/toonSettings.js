// Settings for the Toon (cel-shading + inverted-hull ink outline) rendering style.
export default {
  toneMapping      : 'Neutral',
  exposure         : 1.0,
  shadows          : true,
  steps            : 4,
  defaultColor     : '#cccccc',
  outlineEnabled   : true,
  outlineColor     : '#181a20',
  outlineThickness : 0.018,
};

export const ui = {
  steps            : { type: 'slider', label: 'Cel bands', min: 2, max: 8, step: 1 },
  outlineEnabled   : { type: 'checkbox', label: 'Ink outline' },
  outlineColor     : { type: 'color', label: 'Outline colour' },
  outlineThickness : { type: 'slider', label: 'Outline thickness', min: 0.002, max: 0.08, step: 0.002 },
  exposure         : { type: 'slider', label: 'Exposure', min: 0.2, max: 3, step: 0.05 },
  shadows          : { type: 'checkbox', label: 'Shadows' },
};
