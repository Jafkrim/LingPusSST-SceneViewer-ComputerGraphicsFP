// Host of the theme feature. Plugin folder: preset (one applies, setting "preset").
// Besides the preset, it writes the token uiScale (the layers of index.html are scaled by it): the window over the reference size, so the interface fits a zoomed page or a small window.
// A preset returns { id, name, tokens }; the host writes each token as a CSS variable on the root element (names: ui-kit tokenContract).
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';
import { numberClamp } from '../../shared/math/numberClamp.js';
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
      if (key === 'preset') { if (tracker) pending = tracker.sync().then(apply); }
      else scaleApply(ctx);
    });
  },

  async activate(ctx) {
    tracker = pluginTrack(ctx, 'preset', { pick: (handle) => handle.file === ctx.settings.get('preset') });
    ctx.scope.add(clear);

    const fit = () => scaleApply(ctx);
    globalThis.addEventListener('resize', fit);
    ctx.scope.add(() => {
      globalThis.removeEventListener('resize', fit);
      document.documentElement.style.removeProperty(tokenName('uiScale'));
    });
    fit();
    await tracker.start(apply);
  },

  deactivate() {
    tracker?.clear();
  },
};

// the scale of the interface: the window over the reference size, between minScale and 1 (1 when fitScale is off)
function scaleApply(ctx) {
  const get = ctx.settings.get;
  const fit = get('fitScale')
    ? Math.min(globalThis.innerWidth / get('referenceWidth'), globalThis.innerHeight / get('referenceHeight'))
    : 1;
  document.documentElement.style.setProperty(tokenName('uiScale'), String(numberClamp(fit, get('minScale'), 1)));
}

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
