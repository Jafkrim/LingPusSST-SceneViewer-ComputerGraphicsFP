import { defineConfig } from 'vite';
import contentScan      from './tool/vite/contentScan.js';
import sourceAppRoot    from './tool/vite/sourceAppRoot.js';

export default defineConfig({
  plugins: [
    contentScan(),
    sourceAppRoot(),
  ],
});
