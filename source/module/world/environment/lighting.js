// Default environment directional sun + hemisphere light, dynamically synced to world:timeOfDayChanged.
import { Color, DirectionalLight, Group, HemisphereLight, Vector3 } from 'three';
import { lerp as numberLerp } from '../../../shared/math/numberLerp.js';
import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { sampleDiurnalColor } from '../lib/sunCycle.js';

export function activate(ctx, { scene, store }) {
  const get = ctx.settings.get;
  const { visible: initialVisible = true, sun, hemisphere } = ctx.settings.all();

  const group = new Group();
  group.name = 'EnvironmentLighting';
  group.visible = Boolean(initialVisible);
  group.userData.excludeFromHierarchy = true;
  group.userData.isEnvironment = true;

  const sky = new HemisphereLight(hemisphere.skyColor, hemisphere.groundColor, hemisphere.intensity);
  sky.userData.excludeFromHierarchy = true;
  sky.userData.isEnvironment = true;

  const light = new DirectionalLight(sun.color, sun.intensity);
  light.position.set(...sun.position);
  light.castShadow = sun.castShadow;
  light.shadow.mapSize.set(sun.shadowMapSize, sun.shadowMapSize);
  Object.assign(light.shadow.camera, {
    left   : -sun.shadowExtent,
    right  : sun.shadowExtent,
    top    : sun.shadowExtent,
    bottom : -sun.shadowExtent,
  });
  light.shadow.camera.updateProjectionMatrix();
  light.userData.excludeFromHierarchy = true;
  light.userData.isEnvironment = true;
  light.target.userData.excludeFromHierarchy = true;
  light.target.userData.isEnvironment = true;

  group.add(sky, light, light.target);
  scene.add(group);

  const tmpDir   = new Vector3();
  const aimDir   = new Vector3();
  const tmpEye   = new Vector3();
  const tmpFocus = new Vector3();
  const tmpColor = new Color();

  const applyStatic = () => {
    const s = get('sun');
    const h = get('hemisphere');
    light.color.set(s.color);
    light.intensity = s.intensity;
    light.position.set(...s.position);
    light.target.position.set(0, 0, 0);
    light.target.updateMatrixWorld(true);
    sky.color.set(h.skyColor);
    sky.groundColor.set(h.groundColor);
    sky.intensity = h.intensity;
  };

  const applyTimeOfDay = (tod) => {
    if (!tod || !get('syncWithSky')) {
      applyStatic();
      return;
    }
    const diurnal = get('diurnal');
    const isNight = tod.elevationDeg < 0;

    // Position sun (or opposite moon arc at night) above the horizon so shadows stay clean.
    const d = tod.sunDirection;
    tmpDir.set(d.x, d.y, d.z);
    if (isNight) tmpDir.negate();
    if (tmpDir.y < get('minElevationY')) {
      tmpDir.y = get('minElevationY');
      tmpDir.normalize();
    }

    if (get('autoFitShadow') && store.shadowFit) {
      aimDir.copy(tmpDir).negate();
      store.shadowFit.fit(light.shadow, aimDir, tmpEye, tmpFocus);
      light.position.copy(tmpEye);
      light.target.position.copy(tmpFocus);
      light.target.updateMatrixWorld(true);
    } else {
      light.position.copy(tmpDir).multiplyScalar(get('sunDistance'));
      light.target.position.set(0, 0, 0);
      light.target.updateMatrixWorld(true);
    }

    sampleDiurnalColor(diurnal.sunPalette, tod, tmpColor);
    light.color.copy(tmpColor);
    light.intensity = numberLerp(diurnal.sunNightIntensity, diurnal.sunDayIntensity, tod.dayFactor);

    sampleDiurnalColor(diurnal.skyPalette, tod, tmpColor);
    sky.color.copy(tmpColor);
    sampleDiurnalColor(diurnal.groundPalette, tod, tmpColor);
    sky.groundColor.copy(tmpColor);
    sky.intensity = numberLerp(diurnal.hemiNightIntensity, diurnal.hemiDayIntensity, tod.dayFactor);
  };

  applyTimeOfDay(store.timeOfDay);

  ctx.on('world:timeOfDayChanged', (tod) => applyTimeOfDay(tod));
  ctx.settings.onChange((val, key) => {
    if (key === 'visible') group.visible = Boolean(val);
    if (key === 'syncWithSky' || key === 'autoFitShadow') applyTimeOfDay(store.timeOfDay);
  });

  store.environments?.set('lighting', {
    id         : 'lighting',
    label      : 'Default Lighting',
    getVisible : () => group.visible,
    setVisible(next) {
      group.visible = Boolean(next);
      ctx.settings.set('visible', group.visible);
    },
  });

  ctx.scope.add(() => {
    store.environments?.delete('lighting');
    objectDispose(group);
  });
}
