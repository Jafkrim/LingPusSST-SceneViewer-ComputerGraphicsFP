// boxes: position is the centre of the box.
// collider: collider plugin (world/collider/<name>.js) that makes the boxes solid.
export default {
  visible  : true,
  collider : 'mesh',
  boxes: [
    { position: [0, 1, -10],   size: [2, 2, 2], color: '#c0504d' },
    { position: [8, 2, -4],    size: [2, 4, 2], color: '#4f81bd' },
    { position: [-8, 1.5, -6], size: [3, 3, 3], color: '#9bbb59' },
    { position: [14, 0.5, 6],  size: [4, 1, 4], color: '#f79646' },
    { position: [-12, 3, 8],   size: [2, 6, 2], color: '#8064a2' },
  ],
};

export const ui = {
  visible  : { type: 'checkbox', label: 'Visible' },
  collider : { type: 'dropdown', label: 'Collider', options: { plugins: { host: 'world', kind: 'collider' } } },
};
