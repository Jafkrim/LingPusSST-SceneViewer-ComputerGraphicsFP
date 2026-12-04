// start: partial pose (position in metres, yaw and pitch in radians, pitch below 0 looks down) used the first time.
// onSwitchFrom: 'inherit' | 'restore-own' (the editor keeps its own view). action, keys: see walkSettings.js.
export default {
  start        : { position: { x: 0, y: 8, z: 14 }, yaw: 0, pitch: -0.45 },
  onSwitchFrom : 'restore-own',
  useSpawn     : false,
  action       : 'camera.mode.surveyor',
  keys         : ['Digit2'],
};
