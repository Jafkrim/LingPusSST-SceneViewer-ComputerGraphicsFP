import { defineConfig } from 'vite';
import contentScan      from './source/tool/vite/contentScan.js';
import contentWrite     from './source/tool/vite/contentWrite.js';
import savedSync        from './source/tool/vite/savedSync.js';
import serverHttps      from './source/tool/vite/serverHttps.js';
import sourceAppRoot    from './source/tool/vite/sourceAppRoot.js';
import sourceConfigScan from './source/tool/vite/sourceConfigScan.js';
import sourceModuleScan from './source/tool/vite/sourceModuleScan.js';

export default defineConfig({
  // dev server: pre-bundle the libraries and transform the browser source at start, so the first page load and the first mode changes do not wait for it
  optimizeDeps: { include: ['three', 'three-mesh-bvh'] },
  server: { warmup: { clientFiles: ['./index.html', './main.js', '../core/**/*.js', '../module/**/*.js', '../shared/**/*.js', '../ui-kit/**/*.js', '../config/**/*.js'] } },
  // serverHttps: off by default (see source/config/viteSettings.js); when enabled, the dev server runs over https and HTTP/2.
  plugins: [
    serverHttps(),
    contentScan(),
    contentWrite(),
    sourceConfigScan(),
    sourceModuleScan(),
    savedSync(),
    sourceAppRoot(),
  ],
});
