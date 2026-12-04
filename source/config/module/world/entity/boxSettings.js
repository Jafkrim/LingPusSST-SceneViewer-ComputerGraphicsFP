// The box builder: asset { type: 'box', size: [w, h, d], color } of an entity. These are the values used when the asset leaves one out.
export default {
  size      : [1, 1, 1],
  color     : '#8a8f98',
  roughness : 0.8,
};

export const ui = {
  color     : { type: 'color', label: 'Colour' },
  roughness : { type: 'slider', label: 'Roughness', min: 0, max: 1, step: 0.05 },
};
