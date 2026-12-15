// Settings for the procedural Sky and Dynamic Time-of-Day environment plugin.
export default {
  visible               : true,
  mode                  : 'physical',    // 'physical' (Three.js Sky dome) | 'solid' (flat color backdrop)
  color                 : '#87aacc',
  timeHours             : 10.5,          // 0..24 hours (6 sunrise, 12 noon, 18 sunset)
  azimuthDeg            : 145,           // 0..360 compass bearing of sun arc
  cycleEnabled          : false,         // advance timeHours automatically each frame
  cycleSpeed            : 0.25,          // simulated hours per real second
  turbidity             : 2.5,
  rayleigh              : 1.8,
  mieCoefficient        : 0.003,
  mieDirectionalG       : 0.8,
  dayRadianceScale      : 0.14,          // scales physical Sky HDR radiance at midday to avoid ACES whiteout
  twilightRadianceScale : 0.55,          // radiance scale near sunrise/sunset for rich horizon glow
  nightRadianceScale    : 0.25,          // radiance scale at night
  skyScale              : 4500,
  nightTurbidity        : 1.5,
  nightRayleigh         : 0.18,
  minSunY               : -0.08,
};

export const ui = {
  visible          : { type: 'checkbox', label: 'Visible' },
  mode             : { type: 'dropdown', label: 'Sky mode', options: ['physical', 'solid'] },
  timeHours        : { type: 'slider', label: 'Time of day (h)', min: 0, max: 24, step: 0.05 },
  azimuthDeg       : { type: 'slider', label: 'Sun azimuth (deg)', min: 0, max: 360, step: 1 },
  cycleEnabled     : { type: 'checkbox', label: 'Auto day/night cycle' },
  cycleSpeed       : { type: 'slider', label: 'Cycle speed (h/s)', min: 0.05, max: 4, step: 0.05 },
  dayRadianceScale : { type: 'slider', label: 'Sky brightness', min: 0.05, max: 1.0, step: 0.01 },
  turbidity        : { type: 'slider', label: 'Atmosphere turbidity', min: 0.5, max: 20, step: 0.5 },
  rayleigh         : { type: 'slider', label: 'Rayleigh scattering', min: 0.1, max: 4, step: 0.1 },
  color            : { type: 'color', label: 'Solid sky colour' },
};
