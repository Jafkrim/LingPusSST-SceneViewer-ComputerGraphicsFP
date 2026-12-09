export default {
  visible : true,
  sun: {
    color         : '#fff4e0',
    intensity     : 2.2,
    position      : [30, 50, 20],
    castShadow    : true,
    shadowMapSize : 2048,
    shadowExtent  : 60,
  },
  hemisphere: {
    skyColor    : '#bcd4f0',
    groundColor : '#5a5648',
    intensity   : 0.8,
  },
};

export const ui = {
  visible : { type: 'checkbox', label: 'Visible' },
};
