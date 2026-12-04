import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { DirectionalLight, HemisphereLight } from 'three';

export function activate(ctx, { scene }) {
  const { sun, hemisphere } = ctx.settings.all();

  const sky = new HemisphereLight(hemisphere.skyColor, hemisphere.groundColor, hemisphere.intensity);

  const light = new DirectionalLight(sun.color, sun.intensity);
  light.position.set(...sun.position);
  light.castShadow = sun.castShadow;
  light.shadow.mapSize.set(sun.shadowMapSize, sun.shadowMapSize);
  Object.assign(light.shadow.camera, { left: -sun.shadowExtent, right: sun.shadowExtent, top: sun.shadowExtent, bottom: -sun.shadowExtent });
  light.shadow.camera.updateProjectionMatrix();

  scene.add(sky, light);
  ctx.scope.add(() => { objectDispose(sky); objectDispose(light); });
}
