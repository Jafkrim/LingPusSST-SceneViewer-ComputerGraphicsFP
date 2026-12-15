// Default environment lighting + diurnal sync palette for Dynamic Time-of-Day.
export default {
  visible       : true,
  syncWithSky   : true,
  autoFitShadow : true,
  sunDistance   : 60,
  minElevationY : 0.14,
  sun: {
    color         : '#fff4e0',
    intensity     : 1.85,
    position      : [30, 50, 20],
    castShadow    : true,
    shadowMapSize : 2048,
    shadowExtent  : 60,
  },
  hemisphere: {
    skyColor    : '#bcd4f0',
    groundColor : '#5a5648',
    intensity   : 0.55,
  },
  diurnal: {
    sunDayIntensity       : 1.85,
    sunNightIntensity     : 0.25,
    hemiDayIntensity      : 0.55,
    hemiNightIntensity    : 0.22,
    sunPalette: {
      day      : '#fff5e4',
      twilight : '#ff8c42',
      night    : '#6e8ec8',
    },
    skyPalette: {
      day      : '#a8c6e8',
      twilight : '#c98878',
      night    : '#1a2744',
    },
    groundPalette: {
      day      : '#524e42',
      twilight : '#40342f',
      night    : '#12151f',
    },
  },
};

export const ui = {
  visible       : { type: 'checkbox', label: 'Visible' },
  syncWithSky   : { type: 'checkbox', label: 'Sync sun with Time of Day' },
  autoFitShadow : { type: 'checkbox', label: 'Auto-fit sun shadow frustum' },
};
