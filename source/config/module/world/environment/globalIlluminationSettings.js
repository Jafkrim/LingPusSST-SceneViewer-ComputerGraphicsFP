// Settings for Surface-Cache Global Illumination (indirect bounce irradiance via SH LightProbe).
export default {
  enabled           : true,
  bounceIntensity   : 0.45,
  sampleBudget      : 256,
  updateInterval    : 0.25,
  maxProbeIntensity : 1.5,
  defaultAlbedo     : '#808080',
  sunBounceWeight   : 1.0,
  skyBounceWeight   : 0.65,
  fallbackSunColor  : '#fff5e4',
  fallbackSkyColor  : '#bcd4f0',
  fallbackGndColor  : '#5a5648',
};

export const ui = {
  enabled         : { type: 'checkbox', label: 'Enable Surface-Cache GI' },
  bounceIntensity : { type: 'slider', label: 'GI bounce intensity', min: 0, max: 1.5, step: 0.05 },
  sampleBudget    : { type: 'slider', label: 'Surface cache surfels', min: 32, max: 1024, step: 32 },
  updateInterval  : { type: 'slider', label: 'GI update interval (s)', min: 0.05, max: 2.0, step: 0.05 },
};
