import project from './projectSettings.js';

const { scope } = project;

const failedEvent = 'module:failed';   // emitted for a failed module and for a failed plugin

export default {
  userSettings: {
    folder          : 'config',
    name            : 'core',
    idSeparator     : '.',          // a plugin id <host>.<file> is saved as <host>/<file>.json (same value as idSeparator in viteSettings)
  },

  bootStart: {
    launchNamespace : 'core',
    launchKey       : 'launch',
    unloadEvent     : 'beforeunload',
    flushOn         : { window: ['pagehide'], document: ['visibilitychange'] },
    settingsService : 'settings',     // service with the settings of every module that has a ui description (see core/lib/uiCheck.js)
    provideOwner    : 'app',          // owner name shown for the services passed in `provide`
    flushEvent      : 'app:flush',     // emitted on the bus just before the session and settings are written, so a module can hand over what it holds
  },

  logWrite: {
    prefix          : scope,
    level           : 'info',
    levels          : ['debug', 'info', 'warn', 'error'],
  },

  busCreate: {
    errorEvent      : 'bus:error',
  },

  // folder: where the session of a group is saved when the dev server is up (saved/session/<pack>/<scene>/<namespace>.json); the folder must be in savedSync.folders.
  // groupSeparator: a key "<group>/<rest>" is filed under its group (the last separator splits it). slug: how a group becomes folders (see core/lib/sessionSlug.js): the scene id <pack>:<scene> is split at partSeparator into saved/session/<pack>/<scene>/.
  sessionKeep: {
    prefix          : `${scope}.session`,
    version         : 1,
    throttle        : 500,
    folder          : 'session',
    groupSeparator  : '/',
    slug            : { unsafe: '[^a-z0-9_-]+', max: 80, fallback: 'scene', partSeparator: ':' },
  },

  settingsSave: {
    delay           : 400,
  },

  settingsBind: {
    changeEvent     : 'settings:changed',
  },

  // module.json keys. identityKeys are always allowed; the keys of defaults are the rest.
  // appModes: null means every mode.
  // plugin: the same for a plugin entry made by sourceModuleScan. appModes: null means the host's appModes.
  manifestRead: {
    identityKeys    : ['id', 'name', 'load'],
    defaults        : {
      appModes      : null,
      phase         : 'simulate',
      index         : 0,
      requires      : [],
      parts         : {},
      contributes   : {},
    },
    plugin          : {
      identityKeys  : ['id', 'host', 'kind', 'file', 'load'],
      defaults      : {
        appModes    : null,
        index       : 0,
      },
    },
  },

  // hooks: lifecycle role -> method name on the module object
  moduleRun: {
    hooks           : { init: 'init', activate: 'activate', update: 'update', deactivate: 'deactivate', dispose: 'dispose' },
    progressEvent   : 'module:progress',
    failedEvent,
  },

  // A plugin file exports exactly: metaKeys (read by the scanner, checked here) and the hooks below (role -> export name).
  // maxErrors: hook role -> how many errors in a row make the plugin fail. A role not listed only logs its errors.
  pluginRun: {
    metaKeys        : ['appModes', 'index'],
    hooks           : { activate: 'activate', update: 'update', deactivate: 'deactivate', serializeState: 'serializeState', restoreState: 'restoreState' },
    maxErrors       : { activate: 1, update: 3 },
    failedEvent,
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
    prefetch        : { menu: ['playing', 'editing'], playing: ['paused', 'editing'], paused: ['playing', 'editing'], editing: ['playing', 'paused'] },
    prefetchDelay   : 200,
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
