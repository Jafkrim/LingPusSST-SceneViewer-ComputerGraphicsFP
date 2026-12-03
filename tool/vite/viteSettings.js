import { fileURLToPath } from 'node:url';

const root  = fileURLToPath(new URL('../../', import.meta.url));
const scope = 'lingpus';

export default {
  userSettings: {
    root,
    file          : 'saved/config/vite.json',
  },

  contentScan: {
    pluginName    : `${scope}:content`,
    root,
    contentDir    : 'content',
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

  sourceAppRoot: {
    pluginName    : `${scope}:source-app-root`,
    root,
    appDir        : 'source/app',
    outDir        : 'dist',
    envDir        : '.',
    publicDir     : false,
    emptyOutDir   : true,
    port          : 12169,
    strictPort    : true,
  },
};
