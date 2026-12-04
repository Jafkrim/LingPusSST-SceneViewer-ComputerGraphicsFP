import content from './module/content/contentSettings.js';
import project from './projectSettings.js';

const { scope, hiddenPrefix } = project;

// File ending of a settings file. One value for the scanner that finds them and the write guard that reads the content sources from them.
const settingsSuffix = 'Settings.js';

// Separates host and file in a plugin id (<host>.<file>). One value for both scanners that build ids.
const idSeparator = '.';

// Default settings of every Vite plugin in source/tool/vite, keyed by the plugin's file name.
// root: null = detected (the nearest folder above the tool that holds userSettings.rootMarker).
export default {
  userSettings: {
    root          : null,
    rootMarker    : 'package.json',
    file          : 'saved/config/vite.json',
  },

  contentScan: {
    pluginName    : `${scope}:content-scan`,
    root          : null,
    contentDir    : 'content',
    levels        : ['source', 'pack', 'folder'],
    hiddenPrefix,
    publicPath    : 'content',
    gitAttributes : '.gitattributes',
    packFile      : 'pack.json',
    packRefs      : ['defaultScene', 'thumbnail'],
    virtualId     : 'virtual:content-manifest',
    reloadDelay   : 50,
    reload        : false,   // true: reload the open page when a content file is added or removed. false: no reload (a scene saved by the editor must not reload the page it was saved from)
    live          : true,    // with reload false: push the new content list to the open page without a reload, so scene lists update when a file is added, renamed or removed. false: the change shows at the next page load

    // suffix: match by filename ending | ext: allowed extensions, or '*' for any listed in .gitattributes
    folders: {
      audio         : { ext: ['m4a', 'mp3', 'ogg', 'wav'] },
      environments  : { ext: ['exr', 'hdr', 'ktx2'] },
      models        : { ext: '*' },
      prefabs       : { suffix: ['.prefab.json'] },
      scenes        : { suffix: ['.scene.json'] },
      thumbnails    : { ext: ['jpg', 'jpeg', 'ktx2', 'png', 'webp', 'tga'] },
    },

    fallbackMime  : 'application/octet-stream',
    mime: {
      bin  : 'application/octet-stream',
      exr  : 'image/x-exr',
      glb  : 'model/gltf-binary',
      gltf : 'model/gltf+json',
      hdr  : 'image/vnd.radiance',
      jpeg : 'image/jpeg',
      jpg  : 'image/jpeg',
      json : 'application/json',
      ktx2 : 'image/ktx2',
      m4a  : 'audio/mp4',
      mp3  : 'audio/mpeg',
      ogg  : 'audio/ogg',
      png  : 'image/png',
      tga  : 'image/x-tga',
      wav  : 'audio/wav',
      webp : 'image/webp',
    },
  },

  savedSync: {
    pluginName    : `${scope}:saved-sync`,
    root          : null,
    savedDir      : 'saved',
    mountPath     : 'saved-sync',
    virtualId     : 'virtual:saved-sync',
    folders       : ['config', 'session'],
    // a file is <folder>/<segment>[/<segment>...]<extension>: world.ground is config/world/ground.json
    segmentPattern: '^[A-Za-z0-9_-]+$',   // one folder or file name, without the extension
    extension     : '.json',
    maxDepth      : 3,                    // segments after the folder (host/file = 2)
    protect       : ['vite.json'],        // paths relative to the folder
    emptyDelete   : true,                 // a PUT of {} (nothing differs from the defaults) removes the file and its empty folders
    maxBytes      : 262144,
  },

  // The write guard of content/ (dev only): PUT /<mountPath>/<source>/<pack>/<scene name>.scene.json. Folders, ending and hidden prefix come from contentScan.
  // Which sources are writable comes from the DEFAULT settings of the content sources (sourceDir), never from saved/config.
  contentWrite: {
    pluginName    : `${scope}:content-write`,
    root          : null,
    mountPath     : 'content-write',
    virtualId     : 'virtual:content-write',
    sourceDir     : 'source/config/module/content/source',   // <id><sourceSuffix> = { root, writable } of the content source <id>
    sourceSuffix  : settingsSuffix,
    sceneFolder   : content.sceneFolder,                     // the folder of a pack that holds scenes (same value as the content module reads)
    segmentPattern: '^[A-Za-z0-9_-]+$',                       // one pack id or one part of a scene name, without the ending
    reserved      : ['con', 'prn', 'aux', 'nul', ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`), ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`)],   // names Windows cannot use for a file
    maxDepth      : 3,                                        // parts of a scene name (castle/hall/door = 3)
    maxBytes      : 4194304,
    createPack    : true,                                     // a scene in a pack that does not exist yet creates the pack (with a pack.json)
    packMeta      : { version: '0.1.0' },                     // written into the new pack.json after id and name
  },

  sourceAppRoot: {
    pluginName    : `${scope}:source-app-root`,
    root          : null,
    appDir        : 'source/app',
    outDir        : 'dist',
    envDir        : '.',
    publicDir     : false,
    emptyOutDir   : true,
    port          : 12169,
    strictPort    : true,
  },

  // Dev server over https (HTTP/2, no 6-connection limit for the many source files). Off by default: https needs a one-time certificate warning in the browser.
  // To use it: npm i -D <packageName>, then set enabled to true here or in saved/config/vite.json (your own machine only), and open https://localhost:<port>.
  serverHttps: {
    enabled       : false,
    packageName   : '@vitejs/plugin-basic-ssl',
  },

  sourceConfigScan: {
    pluginName    : `${scope}:source-config-scan`,
    root          : null,
    configDir     : 'source/config/module',
    hiddenPrefix,
    suffix        : settingsSuffix,
    uiExport      : 'ui',          // optional `export const ui = { <setting>: { type, ... } }` in a settings file: how the settings screen shows it
    idSeparator,
    virtualId     : 'virtual:config-manifest',
    reloadDelay   : 50,
  },

  // source/module/<feature>/module.json is a host. <feature>/<kind>/<file>.js is a plugin of that host, id <host><idSeparator><file>.
  // libFolders are never plugin folders. table: the id | host | appModes listing printed when the dev server starts.
  sourceModuleScan: {
    pluginName    : `${scope}:source-module-scan`,
    root          : null,
    moduleDir     : 'source/module',
    levels        : ['feature'],
    pluginLevels  : ['kind'],
    libFolders    : ['lib'],
    pluginExt     : ['js'],
    idSeparator,
    hiddenPrefix,
    moduleFile    : 'module.json',
    entryFile     : 'module.js',
    virtualId     : 'virtual:module-manifest',
    reloadDelay   : 50,

    table: {
      enabled     : true,
      columns     : ['id', 'host', 'appModes'],
      separator   : ' | ',
      empty       : '-',
      any         : '*',
    },
  },
};
