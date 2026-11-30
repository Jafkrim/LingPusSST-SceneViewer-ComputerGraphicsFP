import * as THREE from 'three';
import presetSettings from '@/config/presetSettings.json';

const SHAPE_CFG = presetSettings.shapes;

function buildShapeGeometry(type) {
  const spec = SHAPE_CFG.types[type] ?? SHAPE_CFG.types.cube;
  let geometry;

  switch (type) {
    case 'sphere':
      geometry = new THREE.SphereGeometry(spec.radius, spec.widthSegments, spec.heightSegments);
      break;
    case 'cylinder':
      geometry = new THREE.CylinderGeometry(
        spec.radiusTop,
        spec.radiusBottom,
        spec.height,
        spec.radialSegments
      );
      break;
    case 'plane':
      geometry = new THREE.PlaneGeometry(spec.width, spec.height);
      geometry.rotateX(spec.rotateXRad);
      break;
    case 'cone':
      geometry = new THREE.ConeGeometry(spec.radius, spec.height, spec.radialSegments);
      break;
    case 'torus':
      geometry = new THREE.TorusGeometry(
        spec.radius,
        spec.tube,
        spec.radialSegments,
        spec.tubularSegments
      );
      geometry.rotateX(spec.rotateXRad);
      break;
    case 'cube':
    default:
      geometry = new THREE.BoxGeometry(spec.width, spec.height, spec.depth);
      break;
  }

  return { geometry, defaultName: spec.defaultName };
}

export function createPresetShape(
  type = 'cube',
  { color = SHAPE_CFG.defaultColor, name = null } = {}
) {
  const { geometry, defaultName } = buildShapeGeometry(type);
  const material = new THREE.MeshStandardMaterial({
    color: color ?? SHAPE_CFG.defaultColor,
    roughness: SHAPE_CFG.roughness,
    metalness: SHAPE_CFG.metalness,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name || defaultName;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.presetCategory = 'BasicShape';
  mesh.userData.presetType = type;
  mesh.userData.hideChildrenInHierarchy = true;
  return mesh;
}
