export default {
  title : 'Transform',
  axes  : [
    { index: 0, label: 'X', cssVar: '--lp-axis-x' },
    { index: 1, label: 'Y', cssVar: '--lp-axis-y' },
    { index: 2, label: 'Z', cssVar: '--lp-axis-z' },
  ],
  rows : [
    { key: 'position', label: 'Location', unit: 'm', step: 0.01, precision: 4, defaultValue: [0, 0, 0], resetTitle: 'Reset Location' },
    { key: 'rotation', label: 'Rotation', unit: '°', step: 0.5,  precision: 4, defaultValue: [0, 0, 0], resetTitle: 'Reset Rotation' },
    { key: 'scale',    label: 'Scale',    unit: '',  step: 0.01, precision: 4, defaultValue: [1, 1, 1], resetTitle: 'Reset Scale' },
  ],
};
