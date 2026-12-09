// grid.lift: height of the grid above the ground, so the two do not flicker.
// collider: collider plugin (world/collider/<name>.js) that makes the ground solid; 'none' lets the player fall through.
export default {
  visible   : true,
  size      : 200,
  color     : '#6b7a5c',
  roughness : 1,
  collider  : 'mesh',
  grid      : { divisions: 100, colorCenter: '#2d3a24', colorLine: '#55644a', lift: 0.01 },
};

export const ui = {
  visible   : { type: 'checkbox', label: 'Visible' },
  size      : { type: 'number', label: 'Size (m)', min: 10, max: 2000, step: 10 },
  color     : { type: 'color', label: 'Colour' },
  roughness : { type: 'slider', label: 'Roughness', min: 0, max: 1, step: 0.05 },
  collider  : { type: 'dropdown', label: 'Collider', options: { plugins: { host: 'world', kind: 'collider' } } },
};
