import * as THREE from 'three';
import renderSettings from '@/config/renderSettings.json';
import { SelectionOutlinePass } from './passes/selectionOutlinePass.js';

const RENDERER_CFG = renderSettings.renderer;
const TELEMETRY_CFG = renderSettings.telemetry;

const SHADOW_TYPE_MAP = {
  basic: THREE.BasicShadowMap,
  pcf: THREE.PCFShadowMap,
  pcfSoft: THREE.PCFShadowMap,
  vsm: THREE.VSMShadowMap,
};

export class RenderPipeline {
  constructor({ canvas, scene, camera, eventBus, viewportGuides = null, config = {} }) {
    if (!canvas || !scene || !camera || !eventBus) {
      throw new Error('RenderPipeline requires canvas, scene, camera, and eventBus.');
    }

    this.canvas = canvas;
    this.scene = scene;
    this.camera = camera;
    this.eventBus = eventBus;
    this.viewportGuides = viewportGuides;

    const mergedCfg = { ...RENDERER_CFG, ...config };

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: mergedCfg.antialias,
      powerPreference: mergedCfg.powerPreference,
      stencil: mergedCfg.stencil,
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = mergedCfg.shadowsEnabled;
    this.renderer.shadowMap.type =
      SHADOW_TYPE_MAP[mergedCfg.shadowType] ?? THREE.PCFShadowMap;

    this._supportsReversedZ = Boolean(this.renderer.extensions?.has?.('EXT_clip_control'));
    this._reversedZ = false;
    this.setReversedZ(Boolean(mergedCfg.reversedZ));

    this.composer = null;
    this._styles = new Map();
    this._activeStyle = null;
    this.selectionTool = null;
    this.viewModeController = null;
    this._frameStats = { calls: 0, triangles: 0, lines: 0, points: 0 };

    this._outlinePass = new SelectionOutlinePass();
    this._unsubs = this._bindEvents();
  }

  _bindEvents() {
    return [
      this.eventBus.on('settings:graphicsChanged', (settings = {}) => {
        if (typeof settings.shadowsEnabled === 'boolean') {
          this.renderer.shadowMap.enabled = settings.shadowsEnabled;
          this.renderer.shadowMap.needsUpdate = true;
        }
        if (settings.shadowType && settings.shadowType in SHADOW_TYPE_MAP) {
          this.renderer.shadowMap.type = SHADOW_TYPE_MAP[settings.shadowType];
          this.renderer.shadowMap.needsUpdate = true;
        }
        if (typeof settings.reversedZ === 'boolean') {
          this.setReversedZ(settings.reversedZ);
        }
      }),
      this.eventBus.on('render:setStyle', ({ id } = {}) => {
        if (id) this.setStyle(id);
      }),
      this.eventBus.on('theme:applied', () => {
        this._outlinePass.syncTheme();
      }),
    ];
  }

  setReversedZ(enabled) {
    const next = Boolean(enabled) && this._supportsReversedZ;
    if (this._reversedZ === next && this.renderer.capabilities.reverseDepthBuffer === next) {
      return;
    }
    this._reversedZ = next;
    this.renderer.capabilities.reverseDepthBuffer = next;

    const gl = this.renderer.getContext();
    const clipExt = this.renderer.extensions?.get?.('EXT_clip_control');
    if (clipExt && gl) {
      clipExt.clipControlEXT(
        clipExt.LOWER_LEFT_EXT,
        next ? clipExt.ZERO_TO_ONE_EXT : clipExt.NEGATIVE_ONE_TO_ONE_EXT
      );
    }

    const depthBuf = this.renderer.state.buffers.depth;
    depthBuf.setReversed(next);
    if (!next) {
      depthBuf.setFunc(THREE.LessEqualDepth);
      depthBuf.setClear(1);
      if (gl) {
        gl.depthFunc(gl.LEQUAL);
        gl.clearDepth(1.0);
      }
    }
    this.renderer.state.reset();

    this.camera?.updateProjectionMatrix?.();

    this.scene.traverse((obj) => {
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const mat of mats) {
        mat.needsUpdate = true;
      }
    });

    this.eventBus.emit('render:reversedZChanged', {
      reversedZ: this._reversedZ,
      supported: this._supportsReversedZ,
    });
  }

  registerStyle(id, styleInstance) {
    this._styles.set(id, styleInstance);
    return styleInstance;
  }

  get activeStyle() {
    return this._activeStyle;
  }

  setStyle(id) {
    const next = this._styles.get(id);
    if (!next) {
      throw new Error(`Render style "${id}" is not registered.`);
    }
    if (this._activeStyle === next) return;

    this._activeStyle?.deactivate();
    this._activeStyle = next;
    this._activeStyle.activate();

    this.eventBus.emit('render:styleChanged', { id, label: next.label });
  }

  resize(width, height, _pixelRatio = 1) {
    const dpr = window.devicePixelRatio || 1;
    const cssW = this.canvas?.clientWidth > 0 ? this.canvas.clientWidth : width;
    const cssH = this.canvas?.clientHeight > 0 ? this.canvas.clientHeight : height;

    const physW = Math.max(1, Math.round(cssW * dpr));
    const physH = Math.max(1, Math.round(cssH * dpr));

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(physW, physH, false);
    this.composer?.setSize?.(physW, physH);

    this._outlinePass.resize(physW, physH);
    this._activeStyle?.resize?.(physW, physH, 1);
  }

  update(dt, ctx) {
    this._activeStyle?.update?.(dt, ctx);
    this.eventBus.emit('render:beforeFrame', ctx);

    this.viewModeController?.beforeRender?.(ctx);

    if (this._activeStyle) {
      this._activeStyle.render(this.renderer, this.scene, this.camera);
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.viewModeController?.afterRender?.(ctx);

    // Capture main scene render stats BEFORE the selection silhouette pass resets renderer.info
    const renderInfo = this.renderer.info.render;
    this._frameStats.calls = renderInfo.calls;
    this._frameStats.triangles = renderInfo.triangles;
    this._frameStats.lines = renderInfo.lines;
    this._frameStats.points = renderInfo.points;

    this._outlinePass.render(this.renderer, this.camera, this.selectionTool);
    this.eventBus.emit('render:afterFrame', ctx);
  }

  getTelemetry() {
    const info = this.renderer.info;
    let calls = this._frameStats.calls;
    let triangles = this._frameStats.triangles;

    if (this.viewportGuides?.visible) {
      calls = Math.max(0, calls - TELEMETRY_CFG.viewportGuidesCallsOffset);
      triangles = Math.max(0, triangles - TELEMETRY_CFG.viewportGuidesTrianglesOffset);
    }

    return {
      calls,
      triangles,
      lines: this._frameStats.lines,
      points: this._frameStats.points,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
    };
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
    for (const style of this._styles.values()) {
      style.dispose?.();
    }
    this._styles.clear();
    this._activeStyle = null;
    this.composer?.dispose?.();
    this.renderer.dispose();
    this._outlinePass?.dispose?.();
  }
}
