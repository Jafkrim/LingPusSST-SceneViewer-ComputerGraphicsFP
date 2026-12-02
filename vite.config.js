import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const PROJECT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const PATHS = {
  projectRoot: PROJECT_ROOT,
  appRoot: path.resolve(PROJECT_ROOT, 'source', 'app'),
  outDir: path.resolve(PROJECT_ROOT, 'dist'),
};

const DEFAULTS = {
  host: 'localhost',
  port: 12169,
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, PATHS.projectRoot, 'LINGPUS_');

  return {
    root: PATHS.appRoot,
    base: './',

    server: {
      host: env.LINGPUS_HOST || DEFAULTS.host,
      port: Number(env.LINGPUS_PORT) || DEFAULTS.port,
      fs: { allow: [PATHS.projectRoot] },
    },

    build: {
      outDir: PATHS.outDir,
      emptyOutDir: true,
    },
  };
});
