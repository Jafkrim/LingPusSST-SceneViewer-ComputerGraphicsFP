import path            from 'node:path';
import settingsResolve from './settingsResolve.js';

export default function sourceAppRoot(options = {}) {
  const { pluginName, root, appDir, outDir, envDir, publicDir, emptyOutDir, port, strictPort } = settingsResolve('sourceAppRoot', options);

  return {
    name: pluginName,

    config() {
      const projectRoot = path.resolve(root);

      return {
        root      : path.resolve(projectRoot, appDir),
        envDir    : path.resolve(projectRoot, envDir),
        publicDir,
        build     : { outDir: path.resolve(projectRoot, outDir), emptyOutDir },
        server    : { port, strictPort, fs: { allow: [projectRoot] } },
        preview   : { port, strictPort },
      };
    },
  };
}
