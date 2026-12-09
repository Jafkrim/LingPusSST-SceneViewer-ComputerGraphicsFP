import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { DirectionalLight, Group, HemisphereLight } from 'three';

export function activate(ctx, { scene, store }) {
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

  group.add(sky, light);
  scene.add(group);

  ctx.settings.onChange((val, key) => {
    if (key === 'visible') group.visible = Boolean(val);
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
