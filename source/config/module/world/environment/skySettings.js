// Settings for the procedural Sky and Astronomical Daycycle environment plugin.
// Defaults are anchored to ITS Surabaya, Indonesia (UTC+7, -7.2819, 112.7953).
export default {
  visible             : true,
  mode                : 'physical',    // 'physical' (Three.js Sky dome) | 'solid' (flat color backdrop)
  color               : '#87aacc',
  clockMode           : 'manual',      // 'manual' | 'realtime' | 'simulated'
  timeHours           : 10.5,          // 0..24 local clock hours (used in manual & simulated modes)
  timeOffsetHours     : 0,             // -12..+12 hour offset applied on top of local/realtime clock
  timezoneOffsetHours : 7,             // UTC offset in hours (-12..+14, default UTC+7 WIB)
  dayOfYear           : 172,           // 1..365 (used in manual & simulated modes)
  latitude            : -7.2819,       // degrees (-90..+90)
  longitude           : 112.7953,      // degrees (-180..+180)
  northYawDeg         : 0,             // world North alignment offset in degrees
  cycleSpeed          : 0.25,          // simulated hours per real second (when clockMode === 'simulated')
  realtimeSyncSeconds : 1.0,           // polling interval in seconds when clockMode === 'realtime'
  turbidity           : 4,
  rayleigh            : 1.5,
  mieCoefficient      : 0.004,
  mieDirectionalG     : 0.78,
  skyScale            : 4500,
  nightTurbidity      : 1.5,
  nightRayleigh       : 0.18,
  minSunY             : -0.08,
};

export const ui = {
  visible             : { type: 'checkbox', label: 'Visible' },
  mode                : { type: 'dropdown', label: 'Sky mode', options: ['physical', 'solid'] },
  clockMode           : { type: 'dropdown', label: 'Clock mode', options: ['manual', 'realtime', 'simulated'] },
  timeHours           : { type: 'slider', label: 'Local clock (h)', min: 0, max: 24, step: 0.05 },
  timeOffsetHours     : { type: 'slider', label: 'Time offset (h)', min: -12, max: 12, step: 0.25 },
  timezoneOffsetHours : { type: 'slider', label: 'Timezone (UTC)', min: -12, max: 14, step: 0.5 },
  dayOfYear           : { type: 'slider', label: 'Day of year', min: 1, max: 365, step: 1 },
  latitude            : { type: 'number', label: 'Latitude (deg)', min: -90, max: 90, step: 0.01 },
  longitude           : { type: 'number', label: 'Longitude (deg)', min: -180, max: 180, step: 0.01 },
  northYawDeg         : { type: 'slider', label: 'North heading (deg)', min: 0, max: 360, step: 1 },
  cycleSpeed          : { type: 'slider', label: 'Simulated speed (h/s)', min: 0.05, max: 4, step: 0.05 },
  turbidity           : { type: 'slider', label: 'Atmosphere turbidity', min: 0.5, max: 20, step: 0.5 },
  rayleigh            : { type: 'slider', label: 'Rayleigh scattering', min: 0.1, max: 4, step: 0.1 },
  color               : { type: 'color', label: 'Solid sky colour' },
};
