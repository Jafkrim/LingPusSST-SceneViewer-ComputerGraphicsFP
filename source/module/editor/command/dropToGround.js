// Drops all selected entities straight down onto the surface or floor beneath them (bound to End).
import { Raycaster, Vector3 } from 'three';

const tmpPos    = new Vector3();
const downDir   = new Vector3(0, -1, 0);
const raycaster = new Raycaster();

export function activate(ctx, api) {
  return {
    run() {
      const world   = ctx.service.require('world');
      const spatial = ctx.service.get('spatial');
      const ids     = api.selection.get();
      if (!ids.length) return { dropped: 0 };

      const maxDrop       = ctx.settings.get('maxDropDistance');
      const probeEpsilon  = ctx.settings.get('probeEpsilon');
      const surfaceOffset = ctx.settings.get('surfaceOffset');
      const fallbackY     = ctx.settings.get('fallbackFloorY');
      const movedIds      = [];

      for (const id of ids) {
        const entry = world.entity(id);
        if (!entry?.object) continue;
        const obj = entry.object;
        obj.updateWorldMatrix(true, false);
        obj.getWorldPosition(tmpPos);

        const bottomOffsetY = world.computeBottomOffsetY(id, tmpPos.y);
        const probeOrigin   = { x: tmpPos.x, y: tmpPos.y - bottomOffsetY - probeEpsilon, z: tmpPos.z };

        let targetY = null;
        const hit   = spatial?.groundAt?.(probeOrigin, maxDrop) ?? null;
        if (hit && hit.owner !== id && Number.isFinite(hit.y)) {
          targetY = hit.y;
        } else {
          raycaster.set(new Vector3(tmpPos.x, tmpPos.y - bottomOffsetY + probeEpsilon, tmpPos.z), downDir);
          raycaster.far = maxDrop;
          const snap = world.surfaceSnap?.({
            raycaster,
            ignoreIds    : ids,
            snapToVertex : false,
            bottomOffsetY: 0,
            firstHitOnly : true,
          });
          if (snap?.point && Number.isFinite(snap.point.y)) {
            targetY = snap.point.y;
          } else {
            targetY = fallbackY;
          }
        }

        const nextWorldY = targetY + bottomOffsetY + surfaceOffset;
        const deltaY     = nextWorldY - tmpPos.y;
        if (Math.abs(deltaY) > 1e-6) {
          obj.position.y += deltaY;
          movedIds.push(id);
        }
      }

      if (movedIds.length) world.notifyTransformChanged(movedIds, { commit: true });
      return { dropped: movedIds.length, ids: movedIds };
    },
  };
}
