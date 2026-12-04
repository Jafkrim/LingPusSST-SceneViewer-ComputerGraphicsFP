import { screenBuild } from '../lib/screenBuild.js';

export const appModes = ['paused'];
export const activate = (ctx, api) => ({ build: () => screenBuild(ctx, api) });
