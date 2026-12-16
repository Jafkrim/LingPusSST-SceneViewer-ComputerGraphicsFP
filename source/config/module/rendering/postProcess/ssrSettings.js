// Settings for the Screen-Space Reflections (SSR) post-process pass.
export default {
  enabled         : false,
  intensity       : 0.45,
  maxSteps        : 32,
  stepSize        : 0.18,
  thickness       : 0.35,
  maxDistance     : 28,
  roughnessCutoff : 0.65,
  edgeFade        : 0.15,
  resolutionScale : 0.5,
  fresnelPower    : 3.0,
};

export const ui = {
  enabled         : { type: 'checkbox', label: 'Enable SSR' },
  intensity       : { type: 'slider', label: 'SSR intensity', min: 0, max: 1, step: 0.02 },
  maxSteps        : { type: 'slider', label: 'SSR max steps', min: 8, max: 64, step: 4 },
  stepSize        : { type: 'slider', label: 'SSR step size', min: 0.05, max: 0.6, step: 0.01 },
  thickness       : { type: 'slider', label: 'SSR thickness', min: 0.05, max: 1.5, step: 0.05 },
  maxDistance     : { type: 'slider', label: 'SSR max distance', min: 4, max: 80, step: 1 },
  roughnessCutoff : { type: 'slider', label: 'Roughness cutoff', min: 0.05, max: 1.0, step: 0.02 },
  resolutionScale : { type: 'slider', label: 'SSR resolution scale', min: 0.25, max: 1.0, step: 0.05 },
};
