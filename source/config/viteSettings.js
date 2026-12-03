import project from './projectSettings.js';

const { scope, hiddenPrefix } = project;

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
    folders       : ['config'],
    namePattern   : '^[A-Za-z0-9_-]+\\.json$',
    protect       : ['vite.json'],
    maxBytes      : 262144,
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

  sourceConfigScan: {
    pluginName    : `${scope}:source-config-scan`,
    root          : null,
    configDir     : 'source/config/module',
    hiddenPrefix,
    suffix        : 'Settings.js',
    virtualId     : 'virtual:config-manifest',
    reloadDelay   : 50,
  },

  sourceModuleScan: {
    pluginName    : `${scope}:source-module-scan`,
    root          : null,
    moduleDir     : 'source/module',
    levels        : ['group', 'module'],
    hiddenPrefix,
    moduleFile    : 'module.json',
    entryFile     : 'module.js',
    virtualId     : 'virtual:module-manifest',
    reloadDelay   : 50,
  },
};
