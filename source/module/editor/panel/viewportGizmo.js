// Interactive 2D camera orientation axis triad in the bottom-left viewport corner.
import { axisGizmoCreate } from '../../../ui-kit/widget/axisGizmoCreate.js';

export const index = 50;

let activeTick = null;
export function update(ctx) { activeTick?.(ctx); }

export function activate(ctx) {
  let widget = null;

  activeTick = () => {
    const cam = ctx.service.get('camera')?.object;
    if (widget && cam) widget.update(cam.quaternion);
  };

  ctx.on('theme:applied', () => widget?.syncTheme());

  return {
    title      : ctx.settings.get('title'),
    slot       : 'overlay',
    rawElement : true,
    build() {
      const get = ctx.settings.get;
      widget = axisGizmoCreate({
        sizePx        : get('sizePx'),
        armLengthPx   : get('armLengthPx'),
        labelOffsetPx : get('labelOffsetPx'),
        lineWidthPx   : get('lineWidthPx'),
        fontWeight    : get('fontWeight'),
        fontSizePx    : get('fontSizePx'),
        onSnapView    : (view) => ctx.service.get('camera')?.setViewPreset?.(view),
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
