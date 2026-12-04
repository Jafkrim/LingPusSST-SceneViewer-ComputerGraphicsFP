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

export default {
  init(ctx) {
    const get = ctx.settings.get;
    renderer = new WebGLRenderer({ antialias: get('antialias'), powerPreference: get('powerPreference') });
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, get('maxPixelRatio')));

    ctx.service.provide('rendering', {
      renderer,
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
      renderer.setSize(width, height, false);
      ctx.emit('rendering:resized', { width, height, aspect: width / height });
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
  },

  update(frame) {
    for (const { value } of tracker?.entries() ?? []) value?.render?.(frame);
    post?.update(frame);
    for (const { value } of post?.entries() ?? []) value?.render?.(frame);
  },

  deactivate() {
    tracker?.clear();
    post?.clear();
  },

  dispose() {
    renderer?.dispose();
  },
};
