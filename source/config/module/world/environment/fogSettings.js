// Settings for the Time-of-Day exponential distance fog environment plugin.
export default {
  visible         : true,
  syncWithSky     : true,
  color           : '#b8cde0',
  density         : 0.0045,
  dayDensity      : 0.0035,
  twilightDensity : 0.0065,
  nightDensity    : 0.0085,
  densityScale    : 1.0,
  palette: {
    day      : '#b8cde0',
    twilight : '#c8886e',
    night    : '#121a2d',
  },
};

export const ui = {
  visible      : { type: 'checkbox', label: 'Enable distance fog' },
  syncWithSky  : { type: 'checkbox', label: 'Sync fog with Time of Day' },
  densityScale : { type: 'slider', label: 'Fog density scale', min: 0.1, max: 4, step: 0.1 },
  color        : { type: 'color', label: 'Manual fog colour' },
  density      : { type: 'slider', label: 'Manual fog density', min: 0.0005, max: 0.05, step: 0.0005 },
};
