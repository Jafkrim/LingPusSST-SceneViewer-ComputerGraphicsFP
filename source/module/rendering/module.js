// Host of the rendering feature. Plugin folders: style (one runs, setting "style"), postProcess (every one that runs in this mode), later pass, viewMode.
// Owns the WebGLRenderer and the canvas. A style plugin receives api = { renderer, scene, camera } and returns { render(frame) }.
// A postProcess plugin receives the same api and returns { render(frame) }. It runs after the style, every frame, in plugin order (index, then id),
// and draws over the finished frame: it must not clear it (set renderer.autoClear to false around its own render call and put it back).
// Emits rendering:resized { width, height, aspect }. Provides the "rendering" service.
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';
import { WebGLRenderer } from 'three';

let renderer = null;
let tracker  = null;   // the style
let post     = null;   // the postProcess effects
let lastFrame = null;  // frame of the last update, to draw again right after a resize (setSize clears the canvas)

// A renderer from the settings. contextKeys are the settings that WebGL fixes when the context is made (antialias ...): a change of one builds a new renderer.
function rendererCreate(ctx) {
  const get = ctx.settings.get;
  const made = new WebGLRenderer(Object.fromEntries(get('contextKeys').map((key) => [key, get(key)])));
  made.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, get('maxPixelRatio')));
  return made;
}

export default {
  init(ctx) {
    const get = ctx.settings.get;
    renderer = rendererCreate(ctx);

    ctx.service.provide('rendering', {
      get renderer() { return renderer; },
      // memory and draw numbers for leak checks: stats() before and after a few mode changes should match
      stats: () => ({ ...renderer.info.memory, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    });
  },

  async activate(ctx) {
    const mount = document.querySelector(ctx.settings.get('mount'));
    if (!mount) throw new Error(`mount "${ctx.settings.get('mount')}" is not in the page`);

    const resize = () => {
      const width  = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      const ratio = Math.min(globalThis.devicePixelRatio ?? 1, ctx.settings.get('maxPixelRatio'));
      if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);   // follows the browser zoom
      renderer.setSize(width, height, false);
      ctx.emit('rendering:resized', { width, height, aspect: width / height });
      if (lastFrame) {   // draw before the browser paints: no blank canvas while dragging
        for (const { value } of tracker?.entries() ?? []) value?.render?.(lastFrame);
        for (const { value } of post?.entries() ?? []) value?.render?.(lastFrame);
      }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    mount.append(renderer.domElement);
    ctx.scope.add(() => { observer.disconnect(); renderer.domElement.remove(); });
    resize();

    const api = () => ({ renderer, scene: ctx.service.require('world').scene, camera: ctx.service.require('camera').object });
    tracker = pluginTrack(ctx, 'style', { api, pick: (handle) => handle.file === ctx.settings.get('style') });
    post    = pluginTrack(ctx, 'postProcess', { api });
    await tracker.start();
    await post.start();

    // settings apply at once: a context setting builds a new renderer in the same canvas place and starts the style and effects again, the others change the renderer
    let timer = null;
    const swap = async () => {
      timer = null;
      const old = renderer;
      renderer  = rendererCreate(ctx);
      old.domElement.replaceWith(renderer.domElement);
      resize();
      for (const { handle } of [...tracker.entries(), ...post.entries()]) handle.deactivate();
      await tracker.sync();
      await post.sync();
      old.dispose();
      old.forceContextLoss();
    };
    ctx.settings.onChange((value, key) => {
      if (ctx.settings.get('contextKeys').includes(key)) {
        globalThis.clearTimeout(timer);
        timer = globalThis.setTimeout(() => swap().catch((error) => ctx.log.error(`applying a setting failed: ${error.message}`)), ctx.settings.get('applyDelay'));
      } else {
        renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, ctx.settings.get('maxPixelRatio')));
        resize();
      }
    });
    ctx.scope.add(() => globalThis.clearTimeout(timer));
  },

  update(frame) {
    lastFrame = frame;
    for (const { value } of tracker?.entries() ?? []) value?.render?.(frame);
    post?.update(frame);
    for (const { value } of post?.entries() ?? []) value?.render?.(frame);
  },

  deactivate() {
    lastFrame = null;
    tracker?.clear();
    post?.clear();
  },

  dispose() {
    renderer?.dispose();
  },
};
