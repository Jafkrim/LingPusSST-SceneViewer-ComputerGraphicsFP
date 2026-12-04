// Host of the theme feature. Plugin folder: preset (one applies, setting "preset").
// A preset returns { id, name, tokens }; the host writes each token as a CSS variable on the root element (names: ui-kit tokenContract).
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';
import { tokenName } from '../../ui-kit/style/tokenContract.js';

let tracker = null;
let applied = [];
let pending = Promise.resolve();   // the last preset change that is still being applied

export default {
  init(ctx) {
    ctx.service.provide('theme', {
      get preset() { return ctx.settings.get('preset'); },
      // changing the setting (here or in the settings screen) applies the preset
      setPreset : (file) => { ctx.settings.set('preset', file); return pending; },
    });
    ctx.settings.onChange((value, key) => {
      if (key === 'preset' && tracker) pending = tracker.sync().then(apply);
    });
  },

  async activate(ctx) {
    tracker = pluginTrack(ctx, 'preset', { pick: (handle) => handle.file === ctx.settings.get('preset') });
    ctx.scope.add(clear);
    await tracker.start(apply);
  },

  deactivate() {
    tracker?.clear();
  },
};

function clear() {
  for (const name of applied) document.documentElement.style.removeProperty(name);
  applied = [];
}

function apply() {
  clear();
  for (const { value } of tracker.entries()) {
    for (const [key, token] of Object.entries(value?.tokens ?? {})) {
      const name = tokenName(key);
      document.documentElement.style.setProperty(name, token);
      applied.push(name);
    }
  }
}
