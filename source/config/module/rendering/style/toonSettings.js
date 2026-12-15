// Settings for the Toon (cel-shading + inverted-hull ink outline) rendering style.
export default {
  toneMapping      : 'ACESFilmic',
  exposure         : 0.72,
  shadows          : true,
  steps            : 4,
  albedoScale      : 0.85,
  shadowFloor      : 0.08,
  highlightCap     : 0.92,
  gradientGamma    : 1.8,
  sunScale         : 0.55,
  hemiScale        : 0.2,
  defaultColor     : '#cccccc',
  outlineEnabled   : true,
  outlineColor     : '#181a20',
  outlineThickness : 0.018,
};

export const ui = {
  steps            : { type: 'slider', label: 'Cel bands', min: 2, max: 8, step: 1 },
  albedoScale      : { type: 'slider', label: 'Albedo scale', min: 0.2, max: 1.2, step: 0.02 },
  outlineEnabled   : { type: 'checkbox', label: 'Ink outline' },
  outlineColor     : { type: 'color', label: 'Outline colour' },
  outlineThickness : { type: 'slider', label: 'Outline thickness', min: 0.002, max: 0.08, step: 0.002 },
  exposure         : { type: 'slider', label: 'Exposure', min: 0.2, max: 3, step: 0.05 },
  shadows          : { type: 'checkbox', label: 'Shadows' },
};
