export default {
  title    : 'Material',
  defaults : {
    roughness         : 0.75,
    metalness         : 0.05,
    emissiveIntensity : 0,
    opacity           : 1,
  },
  fields : {
    color             : { label: 'Base Color' },
    roughness         : { label: 'Roughness', min: 0, max: 1, step: 0.02, precision: 2 },
    metalness         : { label: 'Metalness', min: 0, max: 1, step: 0.02, precision: 2 },
    emissive          : { label: 'Emissive' },
    emissiveIntensity : { label: 'Emissive Int.', min: 0, max: 10, step: 0.05, precision: 2 },
    opacity           : { label: 'Opacity', min: 0.05, max: 1, step: 0.02, precision: 2 },
  },
};
