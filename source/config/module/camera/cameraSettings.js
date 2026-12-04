// ui: how the settings screen shows a setting (type, label, min, max, step; see the README). Settings without an entry are not shown.
// sceneFallback, sessionKey, saveInterval: where and how often the pose is saved (see the camera host).
// modeFor: app mode -> file name of the camera/mode plugin that runs in it. An app mode that is not listed runs none.
export default {
  modeFor : { playing: 'walk', editing: 'surveyor' },
  sceneFallback: 'untitled',                 // scene part of the session key while the world has no scene id
  sessionKey   : '{scene}/{mode}',           // key of a mode's saved pose in the session
  saveInterval : 1.5,                        // seconds: the pose is saved this often while it changes
  fov  : 70,
  aspect: 1.7778,   // replaced by the real size as soon as rendering reports it
  near : 0.1,
  far  : 1000,
};

export const ui = {
  fov          : { type: 'slider', label: 'Field of view', min: 30, max: 120, step: 1 },
  near         : { type: 'number', label: 'Near plane', min: 0.01, max: 10, step: 0.01 },
  far          : { type: 'number', label: 'Far plane', min: 50, max: 10000, step: 10 },
  saveInterval : { type: 'number', label: 'Pose save interval (s)', min: 0.5, max: 60, step: 0.5 },
};
