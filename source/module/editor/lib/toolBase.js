// Shared viewport selection + transform gizmo driver reused by select/translate/rotate/scale tool plugins.
import { gizmoDragCreate } from './gizmoDrag.js';
import { pickEntityAtNdc } from './pickEntity.js';

export function toolBaseCreate({ ctx, api, mode = 'none' }) {
  const drag = gizmoDragCreate({ ctx, api });
  drag.setMode(mode);

  let downPos = null;
  let downAlt = false;
  let downAdd = false;

  ctx.on('input:pointerDown', (p) => {
    if (!p || p.button !== 0 || p.overUi) { downPos = null; return; }
    drag.onPointerDown(p);
    if (drag.isDragging()) { downPos = null; return; }
    downPos = { x: p.x, y: p.y };
    downAlt = Boolean(p.altKey || ctx.service.get('input')?.down('camera.orbitModifier'));
    downAdd = Boolean(p.ctrlKey || p.metaKey || ctx.service.get('input')?.down('selection.additive'));
  });

  ctx.on('input:pointerMove', (p) => {
    if (p) drag.onPointerMove(p);
  });

  ctx.on('input:pointerUp', (p) => {
    const consumedByGizmo = drag.isDragging() || drag.consumeClick();
    if (drag.isDragging()) drag.onPointerUp(p);
    if (!p || p.button !== 0 || !downPos || consumedByGizmo) { downPos = null; return; }

    const threshold = ctx.settings.get('clickDragThresholdPx') ?? 4;
    const dx = p.x - downPos.x;
    const dy = p.y - downPos.y;
    const wasAlt = downAlt || Boolean(p.altKey);
    const additive = downAdd || Boolean(p.ctrlKey || p.metaKey);
    downPos = null;

    if (wasAlt || p.overUi || Math.hypot(dx, dy) > threshold) return;
    const cam   = ctx.service.get('camera');
    const world = ctx.service.get('world');
    if (!cam?.object || !world || cam.isNavigating?.()) return;

    const hitId = pickEntityAtNdc(world, cam.object, p.ndcX, p.ndcY);
    if (!hitId) {
      if (!additive) api.selection.set([]);
      return;
    }
    const cur = api.selection.get();
    if (!additive) api.selection.set([hitId]);
    else if (cur.includes(hitId)) api.selection.set(cur.filter((id) => id !== hitId));
    else api.selection.set([...cur, hitId]);
  });

  ctx.on('input:action', ({ action }) => {
    if (action === 'tool.cancel' && drag.isDragging()) drag.cancel();
  });

  ctx.scope.add(() => {
    drag.setMode('none');
    drag.cancel();
  });

  return {
    update : () => drag.update(),
  };
}
