// Settings for the Camera Preset inspector section.
export default {
  title           : 'Camera Preset',
  presetTypes     : ['static', 'dolly', 'orbit'],
  noneTargetLabel : '(None)',
  fields : {
    fov            : { label: 'FOV (°)',       step: 1,    precision: 1, min: 15,   max: 120 },
    durationSec    : { label: 'Duration (s)',  step: 0.25, precision: 2, min: 0.2,  max: 120 },
    offset         : { label: 'Offset',        step: 0.1,  precision: 2, min: -500, max: 500 },
    radius         : { label: 'Radius (m)',    step: 0.2,  precision: 2, min: 0.2,  max: 200 },
    height         : { label: 'Height (m)',    step: 0.1,  precision: 2, min: -100, max: 200 },
    speedDegPerSec : { label: 'Speed (°/s)',   step: 1,    precision: 1, min: -360, max: 360 },
  },
  labels : {
    presetType    : 'Camera Type',
    startOffset   : 'Start Offset',
    endOffset     : 'End Offset',
    loop          : 'Loop Motion',
    pingPong      : 'Ping-Pong',
    lookAtTarget  : 'Look-At Target',
    previewButton : 'Preview / Activate Camera',
    stopButton    : 'Stop Camera Preview',
  },
};
