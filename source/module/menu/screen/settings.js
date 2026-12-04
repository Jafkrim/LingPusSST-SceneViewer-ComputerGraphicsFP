import { settingsBuild, settingsCheck } from '../lib/settingsBuild.js';

export const appModes = ['menu', 'paused'];
export const activate = (ctx, api) => {
  settingsCheck(ctx);
  return { build: (options) => settingsBuild(ctx, api, options) };
};
