import project  from './projectSettings.js';
import vite     from './viteSettings.js';
import core     from './coreSettings.js';

const { hiddenPrefix } = project;
const { sourceModuleScan: moduleScan, sourceConfigScan: configScan } = vite;

// Default settings of `npm run check` (source/tool/check). Plain data.
//
// layers: one entry per top folder of source/. A file may import only what its layer allows.
//   dir        folder of the layer
//   allow      layers whose files it may import (a file of its own layer is allowed when listed)
//   scope      'feature': the layer is a set of features (the first folder below dir). A file may import only the folders
//              of its OWN feature listed in `own`, never another feature.
//   packages   '*' = any package, or a list of allowed package names (empty = none)
//   builtins   may import node: modules
//   virtual    may import virtual: modules (made by the Vite plugins)
//   dom        may use browser globals (domGlobals)
export default {
  userSettings: {
    root        : null,
    rootMarker  : 'package.json',
  },

  hiddenPrefix,
  extensions    : ['.js'],
  strictFlag    : '--strict',     // warnings also fail the run
  failedExit    : 1,

  layers: {
    app     : { dir: 'source/app',     allow: ['core', 'config', 'shared', 'ui-kit'], packages: '*', builtins: false, virtual: true,  dom: true  },
    core    : { dir: 'source/core',    allow: ['core', 'config', 'shared'],           packages: [],  builtins: false, virtual: false, dom: false },
    config  : { dir: 'source/config',  allow: ['config'],                             packages: [],  builtins: false, virtual: false, dom: false },
    module  : { dir: 'source/module',  allow: ['shared', 'ui-kit'],                   packages: '*', builtins: false, virtual: false, dom: true,  scope: 'feature', own: ['lib'] },
    shared  : { dir: 'source/shared',  allow: ['shared'],                             packages: [],  builtins: false, virtual: false, dom: false },
    'ui-kit': { dir: 'source/ui-kit',  allow: ['ui-kit', 'shared'],                   packages: '*', builtins: false, virtual: false, dom: true  },
    tool    : { dir: 'source/tool',    allow: ['tool', 'config'],                     packages: '*', builtins: true,  virtual: false, dom: false },
  },

  // names that exist only in a browser. A bare use in a layer with dom: false is an error.
  domGlobals    : ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'requestAnimationFrame', 'cancelAnimationFrame', 'HTMLElement'],

  // layout of hosts, plugins and settings: the same values the scanners use
  structure: {
    moduleDir     : moduleScan.moduleDir,
    configDir     : configScan.configDir,
    levels        : moduleScan.levels,
    pluginLevels  : moduleScan.pluginLevels,
    libFolders    : moduleScan.libFolders,
    pluginExt     : moduleScan.pluginExt,
    moduleFile    : moduleScan.moduleFile,
    entryFile     : moduleScan.entryFile,
    settingsSuffix: configScan.suffix,
    idSeparator   : moduleScan.idSeparator,

    // how a host reads its plugin kinds: call name -> index of the argument that holds the kind(s), written as a literal.
    // A host can also list its kinds in a setting (the keys below), as world does.
    kindCalls     : { 'ctx.plugins': 0, pluginTrack: 1 },
    kindSettings  : ['kinds'],

    // every mode name the kernel knows (a plugin or host appModes outside this list is probably a typo)
    modes         : [core.modeSwitch.start, ...Object.keys(core.modeSwitch.transitions), ...Object.values(core.modeSwitch.transitions).flat()],
    anyMode       : core.modeSwitch.anyMode,
  },
};
