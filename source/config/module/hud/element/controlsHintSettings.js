// Settings for the subtle bottom-left controls hint bar in playing mode.
export default {
  visible : true,
  items   : [
    { key: 'WASD',  label: 'Move' },
    { key: 'Shift', label: 'Sprint' },
    { key: 'Space', label: 'Jump' },
    { key: 'E',     label: 'Interact' },
    { key: 'Esc',   label: 'Pause' },
  ],
};

export const ui = {
  visible : { type: 'checkbox', label: 'Show controls hint' },
};
