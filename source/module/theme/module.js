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
      if (key === 'preset') { if (tracker) pending = tracker.sync().then(() => apply(ctx)); }
      else scaleApply(ctx);
    });
  },

  async activate(ctx) {
    tracker = pluginTrack(ctx, 'preset', { pick: (handle) => handle.file === ctx.settings.get('preset') });
    ctx.scope.add(clear);

    const fit = () => scaleApply(ctx);
    globalThis.addEventListener('resize', fit);
    globalThis.visualViewport?.addEventListener('resize', fit);   // browser zoom (menu, ctrl +/-) also lands here
    ctx.scope.add(() => {
      globalThis.removeEventListener('resize', fit);
      globalThis.visualViewport?.removeEventListener('resize', fit);
      document.documentElement.style.removeProperty(tokenName('uiScale'));
    });
    fit();
    await tracker.start(() => apply(ctx));
  },

  deactivate() {
    tracker?.clear();
  },
};

// The scale of the interface. Two parts:
//  - zoom: the browser zoom is the device pixel ratio over zoomBaseline (the ratio at 100% zoom). The layers are scaled by 1/zoom, so the interface keeps its
//    size on screen from 25% to 500% zoom (the layers are laid out zoom times larger, see style.css).
//  - fit: the window in screen pixels (CSS px * zoom) over the reference size, between minScale and 1 (1 when fitScale is off), for small windows and phones.
function scaleApply(ctx) {
  const get  = ctx.settings.get;
  const zoom = numberClamp((globalThis.devicePixelRatio || 1) / get('zoomBaseline'), get('zoomMin'), get('zoomMax'));
  const vv   = globalThis.visualViewport;
  const width  = (vv?.width  ?? globalThis.innerWidth)  * zoom;
  const height = (vv?.height ?? globalThis.innerHeight) * zoom;
  const fit  = get('fitScale') ? numberClamp(Math.min(width / get('referenceWidth'), height / get('referenceHeight')), get('minScale'), 1) : 1;
  document.documentElement.style.setProperty(tokenName('uiScale'), String(fit / zoom));
}

function clear() {
  for (const name of applied) document.documentElement.style.removeProperty(name);
  applied = [];
}

function apply(ctx) {
  clear();
  for (const { value } of tracker.entries()) {
    for (const [key, token] of Object.entries(value?.tokens ?? {})) {
      const name = tokenName(key);
      document.documentElement.style.setProperty(name, token);
      applied.push(name);
    }
  }
  ctx?.emit('theme:applied', { preset: ctx.settings.get('preset') });
}
