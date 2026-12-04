import { screenBuild } from '../lib/screenBuild.js';

// Shown after Exit when the browser did not close the tab (it only closes tabs a script opened).
export const appModes = ['menu', 'paused'];
export const activate = (ctx, api) => ({ build: () => screenBuild(ctx, api) });
