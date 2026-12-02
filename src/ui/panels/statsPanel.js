import defaultUiSettings from '@/config/uiSettings.json';
import hudSettings from '@/config/hudSettings.json';
import { GpuTimer } from '@/ui/gpuTimer.js';

const STATS_CFG = hudSettings.statsPanel;

function extractParenthetical(value) {
  if (!value) return STATS_CFG.unavailableText;
  const match = String(value).match(/\(([^)]+)\)/);
  return match ? match[1].trim() : String(value).trim();
}

function parseRendererDetails(rawRenderer, gl) {
  const rawGlsl = gl?.getParameter(gl.SHADING_LANGUAGE_VERSION) || '';
  const fallback = {
    gpu: rawRenderer || STATS_CFG.unknownGpuText,
    backend: 'WebGL',
    vs: STATS_CFG.unavailableText,
    ps: STATS_CFG.unavailableText,
    glsl: extractParenthetical(rawGlsl),
  };

  if (!rawRenderer) return fallback;

  const vsMatch = rawRenderer.match(/\b(vs_\d+_\d+)\b/i);
  const psMatch = rawRenderer.match(/\b(ps_\d+_\d+)\b/i);

  let backend = 'WebGL';
  if (/direct3d\s*12|d3d12/i.test(rawRenderer)) backend = 'Direct3D 12';
  else if (/direct3d\s*11|d3d11/i.test(rawRenderer)) backend = 'Direct3D 11';
  else if (/vulkan/i.test(rawRenderer)) backend = 'Vulkan';
  else if (/metal/i.test(rawRenderer)) backend = 'Metal';
  else if (/opengl/i.test(rawRenderer)) backend = 'OpenGL';

  let gpu = rawRenderer.trim();
  const angleMatch = gpu.match(/^ANGLE\s*\((.+)\)$/i);
  if (angleMatch) {
    const inner = angleMatch[1];
    const commaIdx = inner.indexOf(',');
    let modelPart = commaIdx >= 0 ? inner.slice(commaIdx + 1).trim() : inner.trim();

    modelPart = modelPart
      .replace(/\s*\(0x[0-9a-fA-F]+\)/g, '')
      .replace(/\s+(Direct3D\d+|Vulkan|Metal|OpenGL\s*ES).*$/i, '')
      .replace(/,\s*(D3D\d+|Vulkan|Metal).*$/i, '')
      .replace(/^ANGLE\s+Metal\s+Renderer:\s*/i, '')
      .trim();

    if (modelPart) gpu = modelPart;
  } else {
    gpu = gpu.replace(/\s*\(0x[0-9a-fA-F]+\)/g, '').trim();
  }

  return {
    gpu,
    backend,
    vs: vsMatch ? vsMatch[1] : STATS_CFG.unavailableText,
    ps: psMatch ? psMatch[1] : STATS_CFG.unavailableText,
    glsl: extractParenthetical(rawGlsl),
  };
}

function detectSystemInfo(renderer) {
  const gl = renderer?.getContext?.();
  if (!gl) {
    return {
      gpu: STATS_CFG.unavailableGpuText,
      backend: STATS_CFG.unavailableText,
      vs: STATS_CFG.unavailableText,
      ps: STATS_CFG.unavailableText,
      glsl: STATS_CFG.unavailableText,
    };
  }

  let rawRenderer = gl.getParameter(gl.RENDERER) || '';
  const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
  if (debugExt) {
    const unmasked = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
    if (unmasked) rawRenderer = unmasked;
  }

  return parseRendererDetails(rawRenderer, gl);
}

export class StatsPanel {
  constructor({ eventBus, renderPipeline, config = defaultUiSettings }) {
    this.eventBus = eventBus;
    this.renderPipeline = renderPipeline;
    this.config = config;
    this.visible = Boolean(this.config.panels?.statsVisible);

    const gl = this.renderPipeline?.renderer?.getContext?.() ?? null;
    this._gpuTimer = new GpuTimer(gl, STATS_CFG.maxPendingGpuQueries);
    this._sysInfo = detectSystemInfo(this.renderPipeline?.renderer);

    this.el = document.createElement('aside');
    this.el.className = 'hud-panel hud-stats';

    this.header = document.createElement('div');
    this.header.className = 'hud-panel__header';
    this.header.textContent = STATS_CFG.title;

    this.body = document.createElement('div');
    this.body.className = 'hud-stats__body';

    this.el.append(this.header, this.body);

    this._accumTime = 0;
    this._accumFrames = 0;
    this._fps = 0;
    this._frameMs = (0).toFixed(1);

    this._unsubs = [
      this.eventBus?.on?.('render:beforeFrame', () => {
        if (this.visible) this._gpuTimer.beginFrame();
      }),
      this.eventBus?.on?.('render:afterFrame', () => {
        if (this.visible) this._gpuTimer.endFrame();
      }),
      this.eventBus?.on?.('theme:applied', () => {
        this._renderBody(this.renderPipeline?.getTelemetry?.() ?? {});
      }),
    ].filter(Boolean);

    this._renderBody(this.renderPipeline?.getTelemetry?.() ?? {});
  }

  _line(label, value, muted = false) {
    const cls = muted ? 'hud-stats__line hud-stats__line--muted' : 'hud-stats__line';
    return `<div class="${cls}"><span class="hud-stats__label">${label}</span> <strong class="hud-stats__value">${value}</strong></div>`;
  }

  _divider() {
    return '<div class="hud-stats__divider"></div>';
  }

  _renderBody(info) {
    const labels = STATS_CFG.labels;
    const calls = info.calls ?? 0;
    const triangles = info.triangles ?? 0;
    const gpuTimeText =
      this._gpuTimer.lastGpuMs !== null
        ? `${this._gpuTimer.lastGpuMs.toFixed(2)} ms`
        : STATS_CFG.unavailableText;

    this.body.innerHTML = [
      this._line(labels.glsl, this._sysInfo.glsl, true),
      this._line(labels.graphicsApi, this._sysInfo.backend, true),
      this._line(labels.gpu, this._sysInfo.gpu, true),
      this._divider(),
      this._line(labels.fps, this._fps),
      this._line(labels.frameTime, `${this._frameMs} ms`),
      this._line(labels.gpuTime, gpuTimeText),
      this._line(labels.triangles, triangles),
      this._line(labels.drawCalls, calls),
    ].join('');
  }

  mount(parent) {
    parent.appendChild(this.el);
    this.setVisible(this.visible);
  }

  setVisible(next) {
    this.visible = Boolean(next);
    this.el.style.display = this.visible ? '' : 'none';
  }

  toggle() {
    this.setVisible(!this.visible);
  }

  update(dt, ctx) {
    if (!this.visible) return;
    dt = ctx?.rawDt ?? dt;

    this._gpuTimer.poll();
    this._accumTime += dt;
    this._accumFrames += 1;

    if (this._accumTime >= STATS_CFG.sampleWindowSec) {
      this._fps = Math.round(this._accumFrames / this._accumTime);
      this._frameMs = ((this._accumTime / this._accumFrames) * 1000).toFixed(1);
      this._accumTime = 0;
      this._accumFrames = 0;

      this._renderBody(this.renderPipeline?.getTelemetry?.() ?? {});
    }
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this._gpuTimer.dispose();
    this.el.remove();
  }
}
