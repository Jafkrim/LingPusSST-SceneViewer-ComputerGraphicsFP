// Live viewport rendering telemetry panel (FPS, Frame ms, GPU ms, Triangles, Draw Calls, GLSL/API/GPU adapter).
import { statListCreate } from '../../../ui-kit/widget/statListCreate.js';

export const index = 40;

let activeTick = null;
export function update(ctx, frame) { activeTick?.(ctx, frame); }

export function activate(ctx) {
  let widget  = null;
  let elapsed = 0;
  let frames  = 0;

  activeTick = (_c, frame) => {
    if (!widget) return;
    elapsed += frame.rawDt;
    frames  += 1;
    const win = ctx.settings.get('sampleWindowSec');
    if (elapsed < win) return;

    const fps       = Math.round(frames / elapsed);
    const ms        = ((elapsed / frames) * 1000).toFixed(2);
    const telemetry = ctx.service.get('rendering')?.telemetry?.();
    widget.setValues({
      fps         : `${fps}`,
      frameTime   : `${ms} ms`,
      gpuTime     : telemetry?.gpuMs != null ? `${telemetry.gpuMs.toFixed(2)} ms` : 'N/A',
      triangles   : `${(telemetry?.triangles ?? 0).toLocaleString()}`,
      drawCalls   : `${telemetry?.calls ?? 0}`,
      glsl        : telemetry?.glslVersion ?? 'N/A',
      graphicsApi : telemetry?.graphicsApi ?? 'WebGL',
      gpu         : telemetry?.gpuRenderer ?? 'Unknown GPU',
    });
    elapsed = 0;
    frames  = 0;
  };

  return {
    title      : ctx.settings.get('title'),
    slot       : 'overlay',
    rawElement : true,
    build() {
      widget = statListCreate({
        title : ctx.settings.get('title'),
        rows  : [
          { id: 'fps',         label: 'FPS' },
          { id: 'frameTime',   label: 'Frame Time' },
          { id: 'gpuTime',     label: 'GPU Time' },
          { id: 'triangles',   label: 'Triangles' },
          { id: 'drawCalls',   label: 'Draw Calls' },
          { id: 'glsl',        label: 'GLSL' },
          { id: 'graphicsApi', label: 'Graphics API' },
          { id: 'gpu',         label: 'GPU' },
        ],
      });
      ctx.scope.add(() => {
        activeTick = null;
        widget.dispose();
        widget = null;
      });
      return widget.root;
    },
  };
}
