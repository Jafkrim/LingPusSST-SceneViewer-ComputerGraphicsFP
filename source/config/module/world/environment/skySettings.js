// Settings for the procedural Sky, Astronomical Time-of-Day driver, and fallback IBL environment.
export default {
  visible               : true,
  mode                  : 'physical',    // 'physical' (Three.js Sky dome) | 'solid' (flat color backdrop)
  color                 : '#87aacc',
  clockMode             : 'manual',      // 'manual' | 'realtime' | 'simulated'
  timeHours             : 10.5,          // 0..24 local civil clock hours
  timeOffsetHours       : 0,             // -12..+12 fine offset applied on top of clock
  timezoneOffsetHours   : 7,             // UTC+7 (WIB — Surabaya)
  dayOfYear             : 172,           // 1..365 calendar day of year
  latitude              : -7.2819,       // ITS Surabaya latitude (deg)
  longitude             : 112.7953,      // ITS Surabaya longitude (deg)
  northYawDeg           : 0,             // compass yaw offset (deg) aligning -Z to True North
  cycleSpeed            : 0.25,          // simulated hours per real second when clockMode === 'simulated'
  realtimeSyncInterval  : 1.0,           // seconds between realtime clock polls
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
  envFallbackEnabled    : true,          // lightweight PMREM fallback so reflective PBR materials never turn black without HDRI
  envFallbackSigma      : 0.04,
  envFallbackIntensity  : 0.9,
};

export const ui = {
  visible               : { type: 'checkbox', label: 'Visible' },
  mode                  : { type: 'dropdown', label: 'Sky mode', options: ['physical', 'solid'] },
  clockMode             : { type: 'dropdown', label: 'Clock mode', options: ['manual', 'realtime', 'simulated'] },
  timeHours             : { type: 'slider', label: 'Clock (h)', min: 0, max: 24, step: 0.05 },
  timeOffsetHours       : { type: 'slider', label: 'Time offset (h)', min: -12, max: 12, step: 0.25 },
  timezoneOffsetHours   : { type: 'slider', label: 'Timezone (UTC)', min: -12, max: 14, step: 0.5 },
  dayOfYear             : { type: 'slider', label: 'Day of year', min: 1, max: 365, step: 1 },
  latitude              : { type: 'number', label: 'Latitude (deg)', min: -89.9, max: 89.9, step: 0.01 },
  longitude             : { type: 'number', label: 'Longitude (deg)', min: -180, max: 180, step: 0.01 },
  northYawDeg           : { type: 'slider', label: 'North yaw (deg)', min: -180, max: 180, step: 1 },
  cycleSpeed            : { type: 'slider', label: 'Simulated speed (h/s)', min: 0.05, max: 4, step: 0.05 },
  dayRadianceScale      : { type: 'slider', label: 'Sky brightness', min: 0.05, max: 1.0, step: 0.01 },
  turbidity             : { type: 'slider', label: 'Atmosphere turbidity', min: 0.5, max: 20, step: 0.5 },
  rayleigh              : { type: 'slider', label: 'Rayleigh scattering', min: 0.1, max: 4, step: 0.1 },
  envFallbackEnabled    : { type: 'checkbox', label: 'Fallback reflections (no HDRI)' },
  envFallbackIntensity  : { type: 'slider', label: 'Fallback IBL intensity', min: 0, max: 1.5, step: 0.05 },
  color                 : { type: 'color', label: 'Solid sky colour' },
};
