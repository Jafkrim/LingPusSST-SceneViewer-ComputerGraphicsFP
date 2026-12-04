import { sourceRead }          from './lib/sourceRead.js';
import { virtualModuleCreate } from './lib/virtualModuleCreate.js';
import { writeServe }          from './lib/writeServe.js';
import path                    from 'node:path';
import settingsResolve         from './settingsResolve.js';

// The write guard of content/: the only way the browser writes a scene. Separate from savedSync, which only reaches saved/.
// Which sources are writable is decided here, from the default settings of the content sources (see lib/sourceRead.js), not by the browser.
export default function contentWrite(options = {}) {
  const { pluginName, root, mountPath, virtualId, sourceDir, sourceSuffix, sceneFolder, segmentPattern, reserved, maxDepth, maxBytes, createPack, packMeta } = settingsResolve('contentWrite', options);
  const { contentDir, folders, packFile, hiddenPrefix } = settingsResolve('contentScan');

  const suffix = folders[sceneFolder]?.suffix?.[0];
  if (!suffix) throw new Error(`[settings] contentWrite.sceneFolder "${sceneFolder}" has no suffix in contentScan.folders`);

  const contentRoot = path.resolve(root, contentDir);
  const sourceRoot  = path.resolve(root, sourceDir);

  let viteConfig;
  let serving = false;

  // endpoint is null in build and preview: nothing can be written there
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

      const tag = `[${pluginName}]`;
      writeServe(server, {
        mount          : `/${mountPath}`,
        contentRoot,
        sourcesGet     : () => sourceRead({ dir: sourceRoot, suffix: sourceSuffix, hiddenPrefix, warn: (msg) => viteConfig.logger.warn(`${tag} ${msg}`) }),
        sceneFolder,
        suffix,
        segmentPattern : new RegExp(segmentPattern),
        reserved,
        hiddenPrefix,
        maxDepth,
        maxBytes,
        createPack,
        packFile,
        packMeta,
        log            : (msg) => viteConfig.logger.warn(`${tag} ${msg}`),
      });
    },
  };
}
