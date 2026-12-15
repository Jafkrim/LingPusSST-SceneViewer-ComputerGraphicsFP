// Host of the rendering feature. Plugin folders: style, viewMode, postProcess.
// Owns the WebGLRenderer, live DepthModeController, GpuTimer, frame telemetry, and canvas lifecycle.
import { BasicShadowMap, PCFShadowMap, SRGBColorSpace, VSMShadowMap, WebGLRenderer } from 'three';
import { nameHumanize }    from '../../shared/naming/nameHumanize.js';
import { pluginTrack }     from '../../shared/plugin/pluginTrack.js';
import { depthModeCreate } from './lib/depthMode.js';
import { gpuTimerCreate }  from './lib/gpuTimer.js';

const SHADOW_MAP = {
  basic   : BasicShadowMap,
  pcf     : PCFShadowMap,
  pcfSoft : PCFShadowMap,
  vsm     : VSMShadowMap,
};

let hostCtx       = null;
let renderer      = null;
let depthMode     = null;
let gpuTimer      = null;
let styleTracker  = null;
let viewTracker   = null;
let postTracker   = null;
let lastFrame     = null;
let requestedRevZ = true;
const frameStats  = { calls: 0, triangles: 0, lines: 0, points: 0 };

function rendererCreate(ctx) {
  const get = ctx.settings.get;
  const made = new WebGLRenderer({
    ...Object.fromEntries(get('contextKeys').map((key) => [key, get(key)])),
    reversedDepthBuffer : true,
  });
  made.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, get('maxPixelRatio')));
  made.outputColorSpace   = SRGBColorSpace;
  made.shadowMap.enabled  = Boolean(get('shadowsEnabled'));
  made.shadowMap.type     = SHADOW_MAP[get('shadowType')] ?? PCFShadowMap;
  return made;
}

function readGpuInfo(gl) {
  if (!gl) return { glslVersion: 'N/A', graphicsApi: 'WebGL', gpuRenderer: 'Unavailable' };
  const isWebGL2    = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const graphicsApi = isWebGL2 ? 'WebGL 2.0' : 'WebGL 1.0';
  const glslVersion = gl.getParameter(gl.SHADING_LANGUAGE_VERSION) || 'N/A';
  const debugExt    = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuRenderer = debugExt
    ? (gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || gl.getParameter(gl.RENDERER) || 'Unknown GPU')
    : (gl.getParameter(gl.RENDERER) || 'Unknown GPU');
  return { glslVersion, graphicsApi, gpuRenderer };
}

function emitDepthState(ctx) {
  if (!depthMode || !ctx) return;
  const effective = requestedRevZ && depthMode.supported;
  ctx.emit('rendering:reversedZChanged', {
    reversedZ      : depthMode.current,
    requested      : effective,
    supported      : depthMode.supported,
    pendingRestart : effective !== depthMode.current,
  });
}

function makeApi(ctx) {
  return {
    get renderer() { return renderer; },
    get scene()    { return ctx.service.require('world').scene; },
    get camera()   { return ctx.service.require('camera').object; },
    get viewMode() { return ctx.settings.get('viewMode'); },
  };
}

function renderOnce(ctx, frame) {
  if (!renderer) return;
  const world = ctx.service.get('world');
  const cam   = ctx.service.get('camera')?.object;
  if (!world?.scene || !cam) return;

  const api = { renderer, scene: world.scene, camera: cam, viewMode: ctx.settings.get('viewMode') };
  gpuTimer?.beginFrame();
  depthMode?.syncCamera(cam);

  const views = viewTracker?.entries() ?? [];
  for (const { value } of views) value?.beforeRender?.(api);
  try {
    for (const { value } of styleTracker?.entries() ?? []) value?.render?.(frame);
  } finally {
    for (const { value } of views) value?.afterRender?.(api);
  }

  if (depthMode?.verifyAfterRender(cam, depthMode.current, world.scene)) {
    emitDepthState(ctx);
  }

  // Snapshot scene geometry counts before screen-space overlays reset renderer.info.
  const rInfo = renderer.info.render;
  frameStats.calls     = rInfo.calls;
  frameStats.triangles = rInfo.triangles;
  frameStats.lines     = rInfo.lines;
  frameStats.points    = rInfo.points;

  postTracker?.update(frame);
  for (const { value } of postTracker?.entries() ?? []) value?.render?.(frame);
  gpuTimer?.endFrame();
}

export default {
  init(ctx) {
    hostCtx       = ctx;
    requestedRevZ = Boolean(ctx.settings.get('reversedZ'));
    renderer      = rendererCreate(ctx);
    depthMode     = depthModeCreate(renderer);
    depthMode.apply(requestedRevZ, {});
    gpuTimer      = gpuTimerCreate(renderer.getContext(), ctx.settings.get('maxPendingGpuQueries'));

    ctx.service.provide('rendering', {
      get renderer() { return renderer; },
      get viewMode() { return ctx.settings.get('viewMode'); },

      viewModes: () => ctx.plugins('viewMode').map((h) => ({
        id     : h.file,
        label  : h.ctx.settings.get('label') ?? nameHumanize(h.file),
        action : h.ctx.settings.get('action') ?? '',
      })),

      setViewMode(file) {
        if (!ctx.plugins('viewMode').some((h) => h.file === file)) return false;
        ctx.settings.set('viewMode', file);
        return true;
      },

      depthState: () => ({
        reversedZ      : Boolean(depthMode?.current),
        requested      : Boolean(requestedRevZ && depthMode?.supported),
        supported      : Boolean(depthMode?.supported),
        pendingRestart : Boolean((requestedRevZ && depthMode?.supported) !== depthMode?.current),
      }),

      setReversedZ(enabled) {
        requestedRevZ = Boolean(enabled);
        ctx.settings.set('reversedZ', requestedRevZ);
        const world  = ctx.service.get('world');
        const camera = ctx.service.get('camera');
        const cams   = [camera?.perspectiveCamera, camera?.orthographicCamera].filter(Boolean);
        depthMode?.apply(requestedRevZ, { cameras: cams, scene: world?.scene ?? null });
        emitDepthState(ctx);
      },

      overlay(file) {
        return postTracker?.entries().find(({ handle }) => handle.file === file)?.value ?? null;
      },

      stats: () => ({
        ...renderer.info.memory,
        calls     : renderer.info.render.calls,
        triangles : renderer.info.render.triangles,
      }),

      telemetry() {
        const guides  = ctx.service.get('world')?.guides?.();
        const cOffset = guides?.callsOffset?.() ?? 0;
        const tOffset = guides?.trianglesOffset?.() ?? 0;
        const gpuInfo = readGpuInfo(renderer.getContext());
        return {
          calls      : Math.max(0, frameStats.calls - cOffset),
          triangles  : Math.max(0, frameStats.triangles - tOffset),
          lines      : frameStats.lines,
          points     : frameStats.points,
          geometries : renderer.info.memory.geometries,
          textures   : renderer.info.memory.textures,
          gpuMs      : gpuTimer?.lastGpuMs ?? null,
          ...gpuInfo,
        };
      },
    });
  },

  async activate(ctx) {
    const mount = document.querySelector(ctx.settings.get('mount'));
    if (!mount) throw new Error(`mount "${ctx.settings.get('mount')}" is not in the page`);

    const resize = () => {
      const width  = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      const ratio  = Math.min(globalThis.devicePixelRatio ?? 1, ctx.settings.get('maxPixelRatio'));
      if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      const size = { width, height, aspect: width / height, physW: Math.max(1, Math.round(width * ratio)), physH: Math.max(1, Math.round(height * ratio)) };
      for (const { value } of [...(styleTracker?.entries() ?? []), ...(postTracker?.entries() ?? [])]) {
        value?.resize?.(size.physW, size.physH);
      }
      ctx.emit('rendering:resized', size);
      if (lastFrame) renderOnce(ctx, lastFrame);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    mount.append(renderer.domElement);
    ctx.scope.add(() => { observer.disconnect(); renderer.domElement.remove(); });
    resize();

    const api = makeApi(ctx);
    styleTracker = pluginTrack(ctx, 'style',       { api, pick: (h) => h.file === ctx.settings.get('style') });
    viewTracker  = pluginTrack(ctx, 'viewMode',    { api, pick: (h) => h.file === ctx.settings.get('viewMode') });
    postTracker  = pluginTrack(ctx, 'postProcess', { api });

    await styleTracker.start();
    await viewTracker.start(() => ctx.emit('rendering:viewModeChanged', { id: ctx.settings.get('viewMode') }));
    await postTracker.start();

    ctx.on('input:action', ({ action }) => {
      const hit = ctx.plugins('viewMode').find((h) => h.ctx.settings.get('action') === action);
      if (hit) ctx.service.get('rendering').setViewMode(hit.file);
    });

    const world  = ctx.service.get('world');
    const camera = ctx.service.get('camera');
    depthMode?.apply(requestedRevZ, {
      cameras : [camera?.perspectiveCamera, camera?.orthographicCamera].filter(Boolean),
      scene   : world?.scene ?? null,
    });
    emitDepthState(ctx);

    let timer = null;
    const swap = async () => {
      timer = null;
      const old = renderer;
      gpuTimer?.dispose();
      renderer  = rendererCreate(ctx);
      depthMode = depthModeCreate(renderer);
      depthMode.apply(requestedRevZ, {
        cameras : [camera?.perspectiveCamera, camera?.orthographicCamera].filter(Boolean),
        scene   : world?.scene ?? null,
      });
      gpuTimer = gpuTimerCreate(renderer.getContext(), ctx.settings.get('maxPendingGpuQueries'));
      old.domElement.replaceWith(renderer.domElement);
      resize();
      for (const { handle } of [...styleTracker.entries(), ...viewTracker.entries(), ...postTracker.entries()]) handle.deactivate();
      await styleTracker.sync();
      await viewTracker.sync();
      await postTracker.sync();
      old.dispose();
      old.forceContextLoss();
      emitDepthState(ctx);
    };

    ctx.settings.onChange((value, key) => {
      if (ctx.settings.get('contextKeys').includes(key)) {
        globalThis.clearTimeout(timer);
        timer = globalThis.setTimeout(() => swap().catch((err) => ctx.log.error(`applying a setting failed: ${err.message}`)), ctx.settings.get('applyDelay'));
      } else if (key === 'viewMode') {
        viewTracker?.sync().then(() => ctx.emit('rendering:viewModeChanged', { id: value }));
      } else if (key === 'style') {
        styleTracker?.sync();
      } else if (key === 'reversedZ') {
        requestedRevZ = Boolean(value);
        const cams = [camera?.perspectiveCamera, camera?.orthographicCamera].filter(Boolean);
        depthMode?.apply(requestedRevZ, { cameras: cams, scene: world?.scene ?? null });
        emitDepthState(ctx);
      } else if (key === 'shadowsEnabled' || key === 'shadowType') {
        renderer.shadowMap.enabled    = Boolean(ctx.settings.get('shadowsEnabled'));
        renderer.shadowMap.type       = SHADOW_MAP[ctx.settings.get('shadowType')] ?? PCFShadowMap;
        renderer.shadowMap.needsUpdate = true;
      } else {
        renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, ctx.settings.get('maxPixelRatio')));
        resize();
      }
    });
    ctx.scope.add(() => globalThis.clearTimeout(timer));
  },

  update(frame) {
    lastFrame = frame;
    if (hostCtx) renderOnce(hostCtx, frame);
  },

  deactivate() {
    lastFrame = null;
    styleTracker?.clear();
    viewTracker?.clear();
    postTracker?.clear();
  },

  dispose() {
    gpuTimer?.dispose();
    gpuTimer  = null;
    depthMode = null;
    renderer?.dispose();
    hostCtx = null;
  },
};
