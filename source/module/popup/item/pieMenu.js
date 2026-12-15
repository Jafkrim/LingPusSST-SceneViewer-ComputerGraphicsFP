// Hold-release radial pie menu popup item. Resolves { selected: item | null }.
import { pieMenuCreate } from '../../../ui-kit/widget/pieMenuCreate.js';

export const appModes = ['editing'];

export function activate(ctx) {
  return {
    build(params = {}, api) {
      const get = ctx.settings.get;
      let closed = false;

      const pie = pieMenuCreate({
        title          : params.title ?? '',
        items          : params.items ?? [],
        centerX        : params.centerX ?? (globalThis.innerWidth * 0.5),
        centerY        : params.centerY ?? (globalThis.innerHeight * 0.5),
        radiusPx       : params.radiusPx ?? get('radiusPx'),
        verticalFactor : params.verticalFactor ?? get('verticalFactor'),
        squirclePower  : params.squirclePower ?? get('squirclePower'),
        deadzonePx     : params.deadzonePx ?? get('deadzonePx'),
        ringRadiusPx   : params.ringRadiusPx ?? get('ringRadiusPx'),
        edgePaddingPx  : params.edgePaddingPx ?? get('edgePaddingPx'),
        onSelect       : (item) => finish(item),
        onCancel       : () => finish(null),
      });

      const onKeyUp = (e) => {
        if (params.holdCode && e.code === params.holdCode) {
          e.preventDefault();
          finish(pie.getHovered());
        }
      };
      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          finish(null);
        }
      };

      function finish(selected) {
        if (closed) return;
        closed = true;
        globalThis.removeEventListener('keyup', onKeyUp, true);
        globalThis.removeEventListener('keydown', onKeyDown, true);
        pie.dispose();
        api.close({ selected });
      }

      globalThis.addEventListener('keyup', onKeyUp, true);
      globalThis.addEventListener('keydown', onKeyDown, true);
      return pie.root;
    },
  };
}
