import { defineConfig } from 'vite';
import contentScan      from './source/tool/vite/contentScan.js';
import savedSync        from './source/tool/vite/savedSync.js';
import sourceAppRoot    from './source/tool/vite/sourceAppRoot.js';
import sourceConfigScan from './source/tool/vite/sourceConfigScan.js';
import sourceModuleScan from './source/tool/vite/sourceModuleScan.js';

export default defineConfig({
  plugins: [
    contentScan(),
    sourceConfigScan(),
    sourceModuleScan(),
    savedSync(),
    sourceAppRoot(),
  ],
});
