import project from './projectSettings.js';

const { scope } = project;

export default {
  userSettings: {
    folder          : 'config',
    name            : 'core',
  },

  bootStart: {
    launchNamespace : 'core',
    launchKey       : 'launch',
    unloadEvent     : 'beforeunload',
    flushOn         : { window: ['pagehide'], document: ['visibilitychange'] },
  },

  logWrite: {
    prefix          : scope,
    level           : 'info',
    levels          : ['debug', 'info', 'warn', 'error'],
  },

  busCreate: {
    errorEvent      : 'bus:error',
  },

  sessionKeep: {
    prefix          : `${scope}.session`,
    version         : 1,
    throttle        : 500,
  },

  settingsSave: {
    delay           : 400,
  },

  settingsBind: {
    changeEvent     : 'settings:changed',
  },

  // module.json keys. identityKeys are always allowed; the keys of defaults are the rest.
  // appModes: null means every mode.
  manifestRead: {
    identityKeys    : ['id', 'name', 'load'],
    defaults        : {
      appModes      : null,
      phase         : 'simulate',
      index         : 0,
      requires      : [],
      parts         : {},
      contributes   : {},
      settings      : {},
    },
  },

  // hooks: lifecycle role -> method name on the module object
  moduleRun: {
    hooks           : { init: 'init', activate: 'activate', update: 'update', deactivate: 'deactivate', dispose: 'dispose' },
    progressEvent   : 'module:progress',
    failedEvent     : 'module:failed',
  },

  // transitions: mode -> modes it may go to. phases: mode -> phases that run (missing = all).
  // prefetch: mode -> modes whose module chunks are loaded in the background after entering it.
  modeSwitch: {
    start           : 'menu',
    anyMode         : '*',
    changedEvent    : 'mode:changed',
    transitions     : {
      menu          : ['playing', 'editing'],
      playing       : ['paused', 'editing'],
      paused        : ['playing', 'editing', 'menu'],
      editing       : ['playing', 'menu'],
    },
    phases          : { paused: ['input', 'render', 'ui'] },
    prefetch        : {},
    prefetchDelay   : 1000,
  },

  // phases run in this order every frame. maxDelta/step are in seconds.
  loopRun: {
    phases          : ['input', 'simulate', 'render', 'ui'],
    maxDelta        : 0.1,
    timeScale       : 1,
    step            : 1 / 60,
    maxSteps        : 5,
    maxErrors       : 3,
  },
};
