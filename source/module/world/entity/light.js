// Entity builder for dynamic scene lights ({ type: 'light', lightType: 'point'|'spot'|'directional'|'area', ... }).
import { DirectionalLight, PointLight, RectAreaLight, SpotLight } from 'three';
import {
  applyLightProps,
  applyShadowDefaults,
  getAimLocalDirection,
  installAutoAim,
  makeShadowPositionIndependent,
  syncLightTransform,
} from '../lib/lightSync.js';

let rectAreaInitialized = false;
async function ensureRectAreaUniforms() {
  if (rectAreaInitialized) return;
  rectAreaInitialized = true;
  try {
    const { RectAreaLightUniformsLib } = await import('three/addons/lights/RectAreaLightUniformsLib.js');
    RectAreaLightUniformsLib.init();
  } catch {
    rectAreaInitialized = false;
  }
}

export const activate = (ctx, { scene, store }) => ({
  catalog() {
    return ctx.settings.get('catalog') ?? [];
  },
  defaultPosition() {
    return ctx.settings.get('clickSpawnPosition') ?? [0, 0, 0];
  },
  preset(presetType) {
    if (!(ctx.settings.get('catalog') ?? []).some((item) => item.id === presetType)) return null;
    return {
      asset    : { type: 'light', lightType: presetType },
      category : ctx.settings.get('category'),
      metadata : { presetCategory: ctx.settings.get('presetCategory'), presetType },
    };
  },
  build(entity) {
    const asset     = entity.asset ?? {};
    const kind      = asset.lightType ?? 'point';
    const types     = ctx.settings.get('types');
    const spec      = types[kind] ?? types.point;
    const color     = asset.color ?? ctx.settings.get('defaultColor');
    const intensity = asset.intensity ?? spec.intensity;

    let light;
    switch (kind) {
      case 'directional':
        light = new DirectionalLight(color, intensity);
        light.userData.aimLocal = getAimLocalDirection(kind, types);
        light.castShadow = asset.castShadow ?? Boolean(spec.castShadow);
        applyShadowDefaults(light, spec);
        light.target.name = spec.targetName;
        light.target.userData.excludeFromHierarchy = true;
        scene.add(light.target);
        makeShadowPositionIndependent(light, store.shadowFit, spec.shadowFit);
        installAutoAim(light);
        break;
      case 'spot':
        light = new SpotLight(color, intensity, spec.distance, spec.angleRad, spec.penumbra, spec.decay);
        light.userData.aimLocal = getAimLocalDirection(kind, types);
        light.castShadow = asset.castShadow ?? Boolean(spec.castShadow);
        applyShadowDefaults(light, spec);
        light.target.name = spec.targetName;
        light.target.userData.excludeFromHierarchy = true;
        scene.add(light.target);
        installAutoAim(light);
        break;
      case 'area':
        ensureRectAreaUniforms();
        light = new RectAreaLight(color, intensity, spec.width, spec.height);
        break;
      case 'point':
      default:
        light = new PointLight(color, intensity, spec.distance, spec.decay);
        light.castShadow = asset.castShadow ?? Boolean(spec.castShadow);
        applyShadowDefaults(light, spec);
        break;
    }

    light.rotation.order = ctx.settings.get('rotationOrder') ?? 'YXZ';
    light.userData.presetCategory = 'BasicLight';
    light.userData.presetType     = kind;
    applyLightProps(light, asset);
    syncLightTransform(light);
    return light;
  },
});
