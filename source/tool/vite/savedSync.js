import { savedServe }          from './lib/savedServe.js';
import { virtualModuleCreate } from './lib/virtualModuleCreate.js';
import path                    from 'node:path';
import settingsResolve         from './settingsResolve.js';

export default function savedSync(options = {}) {
  const { pluginName, root, savedDir, mountPath, virtualId, folders, namePattern, protect, maxBytes } = settingsResolve('savedSync', options);

  const savedRoot = path.resolve(root, savedDir);

  let viteConfig;
  let serving = false;

  // endpoint is null in build and preview: the browser then keeps settings in memory only
  const virtual = virtualModuleCreate(virtualId, () =>
    `export default ${JSON.stringify({ endpoint: serving ? `${viteConfig.base}${mountPath}` : null })};`);

  return {
    name: pluginName,

    configResolved(config) {
      viteConfig = config;
    },

    resolveId: virtual.resolveId,
    load     : virtual.load,

    configureServer(server) {
      serving = true;

      savedServe(server, {
        mount       : `/${mountPath}`,
        rootDir     : savedRoot,
        folders,
        namePattern : new RegExp(namePattern),
        protect,
        maxBytes,
      });
    },
  };
}
