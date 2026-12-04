// speed: metres per second. pitchLimit: radians. bindings: names of the input actions Walk reads (see inputSettings.js).
// start: partial pose (position, yaw, pitch in radians) Walk begins from when nothing is saved; y is the eyes.
// onSwitchFrom: 'inherit' (continue from the pose the previous camera mode left) | 'restore-own' (the pose Walk had last, so the player
// and the editor camera each keep their own place).
// useSpawn: start at the scene's PlayerStart when no pose is saved.
// action, keys: the input action that switches to this camera mode, and its key codes (the camera host binds them).
//
// The body (a capsule, see lib/bodyMove.js). Lengths in metres, angles in degrees.
//   radius          width of the body (half)
//   bodyHeight      feet to top of the head; eyeHeight is where the camera sits inside it
//   stepHeight      the highest kerb or stair walked up without jumping; also how far above the feet a wall must start to block
//   snapDown        how far down the body still sticks to the ground when it walks off a kerb or down a slope
//   gravity, jumpSpeed   m/s^2 and m/s
//   maxSlopeDeg     steeper than this cannot be stood on; the body slides down it at slideSpeed (m/s)
//   maxStepLength, maxSubsteps   a frame is cut so no part moves further than this (stops fast bodies tunnelling through thin walls)
//   validatePose    a pose restored from an earlier visit is checked (inside geometry, over empty space = back to spawn); validateDrop is "empty space" depth
//   voidY           below this height the body is put back at the spawn point
//   dropFrom        without a spawn point the body is put on the ground below this height (metres)
export default {
  eyeHeight        : 1.7,
  speed            : 4.5,
  sprintMultiplier : 1.8,
  lookSensitivity  : 0.0022,
  pitchLimit       : 1.5,
  radius           : 0.35,
  bodyHeight       : 1.8,
  stepHeight       : 0.45,
  snapDown         : 0.3,
  gravity          : 20,
  jumpSpeed        : 7,
  maxSlopeDeg      : 50,
  slideSpeed       : 3,
  maxStepLength    : 0.2,
  maxSubsteps      : 8,
  validatePose     : true,
  validateDrop     : 30,
  voidY            : -50,
  dropFrom         : 100,
  start            : { position: { x: 0, z: 8 }, yaw: 0, pitch: 0 },
  onSwitchFrom     : 'restore-own',
  useSpawn         : true,
  action           : 'camera.mode.walk',
  keys             : ['Digit1'],
  bindings         : {
    forward : 'move.forward',
    back    : 'move.back',
    left    : 'move.left',
    right   : 'move.right',
    sprint  : 'move.sprint',
    jump    : 'move.jump',
  },
};

export const ui = {
  useSpawn         : { type: 'checkbox', label: 'Start at PlayerStart' },
  eyeHeight        : { type: 'slider', label: 'Eye height (m)', min: 0.5, max: 3, step: 0.05 },
  speed            : { type: 'slider', label: 'Speed (m/s)', min: 0.5, max: 20, step: 0.1 },
  sprintMultiplier : { type: 'slider', label: 'Sprint multiplier', min: 1, max: 5, step: 0.1 },
  lookSensitivity  : { type: 'number', label: 'Look sensitivity', min: 0.0001, max: 0.02, step: 0.0001 },
  pitchLimit       : { type: 'slider', label: 'Pitch limit (rad)', min: 0.5, max: 1.57, step: 0.01 },
  radius           : { type: 'slider', label: 'Body radius (m)', min: 0.1, max: 1, step: 0.01 },
  bodyHeight       : { type: 'slider', label: 'Body height (m)', min: 0.8, max: 3, step: 0.05 },
  stepHeight       : { type: 'slider', label: 'Step height (m)', min: 0, max: 1, step: 0.01 },
  snapDown         : { type: 'slider', label: 'Ground snap (m)', min: 0, max: 1, step: 0.01 },
  gravity          : { type: 'slider', label: 'Gravity (m/s²)', min: 1, max: 60, step: 0.5 },
  jumpSpeed        : { type: 'slider', label: 'Jump speed (m/s)', min: 0, max: 20, step: 0.1 },
  maxSlopeDeg      : { type: 'slider', label: 'Steepest slope (°)', min: 10, max: 85, step: 1 },
  slideSpeed       : { type: 'slider', label: 'Slide speed (m/s)', min: 0, max: 20, step: 0.1 },
  maxStepLength    : { type: 'number', label: 'Largest move per substep (m)', min: 0.05, max: 1, step: 0.05 },
  maxSubsteps      : { type: 'number', label: 'Most substeps per frame', min: 1, max: 32, step: 1 },
  validatePose     : { type: 'checkbox', label: 'Check the restored pose' },
  validateDrop     : { type: 'number', label: 'Empty space below (m)', min: 1, max: 500, step: 1 },
  voidY            : { type: 'number', label: 'Void height (m)', min: -1000, max: 0, step: 10 },
  dropFrom         : { type: 'number', label: 'Drop-in height (m)', min: 1, max: 1000, step: 10 },
};
