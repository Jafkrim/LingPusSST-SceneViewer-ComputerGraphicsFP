// Entity builder for procedural 1m primitive shapes ({ type: 'shape', shape: 'cube'|'sphere'|'cylinder'|'plane'|'cone'|'torus' }).
import { BoxGeometry, ConeGeometry, CylinderGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';

function geometryFor(kind, spec) {
  switch (kind) {
    case 'sphere':
      return new SphereGeometry(spec.radius, spec.widthSegments, spec.heightSegments);
    case 'cylinder':
      return new CylinderGeometry(spec.radiusTop, spec.radiusBottom, spec.height, spec.radialSegments);
    case 'plane': {
      const geo = new PlaneGeometry(spec.width, spec.height);
      geo.rotateX(spec.rotateXRad);
      return geo;
    }
    case 'cone':
      return new ConeGeometry(spec.radius, spec.height, spec.radialSegments);
    case 'torus': {
      const geo = new TorusGeometry(spec.radius, spec.tube, spec.radialSegments, spec.tubularSegments);
      geo.rotateX(spec.rotateXRad);
      return geo;
    }
    case 'cube':
    default:
      return new BoxGeometry(spec.width, spec.height, spec.depth);
  }
}

export const activate = (ctx) => ({
  catalog() {
    return ctx.settings.get('catalog') ?? [];
  },
  defaultPosition() {
    return ctx.settings.get('clickSpawnPosition') ?? [0, 0, 0];
  },
  preset(presetType) {
    if (!(ctx.settings.get('catalog') ?? []).some((item) => item.id === presetType)) return null;
    return {
      asset    : { type: 'shape', shape: presetType },
      category : ctx.settings.get('category'),
      metadata : { presetCategory: ctx.settings.get('presetCategory'), presetType },
    };
  },
  build(entity) {
    const asset   = entity.asset ?? {};
    const kind    = asset.shape ?? 'cube';
    const types   = ctx.settings.get('types');
    const spec    = types[kind] ?? types.cube;
    const color   = asset.color ?? ctx.settings.get('defaultColor');
    const rough   = asset.roughness ?? ctx.settings.get('roughness');
    const metal   = asset.metalness ?? ctx.settings.get('metalness');

    const mesh = new Mesh(geometryFor(kind, spec), new MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.presetCategory = ctx.settings.get('presetCategory');
    mesh.userData.presetType     = kind;
    return mesh;
  },
});
