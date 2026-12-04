import { screenBuild } from '../lib/screenBuild.js';

export const appModes = ['menu'];
export const activate = (ctx, api) => ({ build: () => screenBuild(ctx, api) });
