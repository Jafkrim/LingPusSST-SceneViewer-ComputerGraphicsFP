// Exponential distance fog (FogExp2) synced dynamically to world:timeOfDayChanged.
import { Color, FogExp2 } from 'three';
import { lerp as numberLerp } from '../../../shared/math/numberLerp.js';
import { sampleDiurnalColor } from '../lib/sunCycle.js';

export function activate(ctx, { scene, store }) {
  const get    = ctx.settings.get;
  const before = scene.fog;
  const fog    = new FogExp2(get('color'), get('density'));
  const tmpCol = new Color();
  let visible  = Boolean(get('visible'));

  const sync = (tod = store.timeOfDay) => {
    if (!visible) {
      scene.fog = before;
      return;
    }
    if (get('syncWithSky') && tod) {
      sampleDiurnalColor(get('palette'), tod, tmpCol);
      fog.color.copy(tmpCol);
      const baseDensity = tod.elevationDeg <= 0
        ? numberLerp(get('nightDensity'), get('twilightDensity'), tod.twilightFactor)
        : numberLerp(get('twilightDensity'), get('dayDensity'), tod.dayFactor);
      fog.density = Math.max(0, baseDensity * get('densityScale'));
    } else {
      fog.color.set(get('color'));
      fog.density = Math.max(0, get('density') * get('densityScale'));
    }
    scene.fog = fog;
  };

  sync();

  ctx.on('world:timeOfDayChanged', (tod) => sync(tod));
  ctx.settings.onChange((val, key) => {
    if (key === 'visible') visible = Boolean(val);
    sync();
  });

  store.environments?.set('fog', {
    id         : 'fog',
    label      : 'Distance Fog',
    getVisible : () => visible,
    setVisible(next) {
      visible = Boolean(next);
      ctx.settings.set('visible', visible);
      sync();
    },
  });

  ctx.scope.add(() => {
    store.environments?.delete('fog');
    if (scene.fog === fog) scene.fog = before;
  });
}
