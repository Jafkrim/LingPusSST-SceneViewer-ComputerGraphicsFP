// Preset spawnable camera entities: Static, Dolly, and Orbit viewpoints for guided tours and cinematics.
export default {
  clickSpawnPosition : [0, 2, 6],
  rotationOrder      : 'YXZ',
  frustumColor       : '#38bdf8',
  activeFrustumColor : '#f59e0b',
  frustumDepth       : 1.15,
  bodySize           : [0.38, 0.26, 0.44],
  bodyOpacity        : 0.22,
  catalog : [
    { id: 'static', label: 'Static Camera' },
    { id: 'dolly',  label: 'Dolly Camera' },
    { id: 'orbit',  label: 'Orbit Camera' },
  ],
  defaults : {
    fov : 60,
    dolly : {
      startOffset    : [-4, 0, 0],
      endOffset      : [4, 0, 0],
      durationSec    : 6,
      loop           : true,
      pingPong       : true,
      lookAtTargetId : '',
    },
    orbit : {
      radius         : 6,
      height         : 2.5,
      speedDegPerSec : 25,
      lookAtTargetId : '',
    },
  },
};

export const ui = {
  frustumColor       : { type: 'color', label: 'Camera frustum colour' },
  activeFrustumColor : { type: 'color', label: 'Active camera colour' },
};
