import * as THREE from 'three';

export const BASIC_SHAPES = Object.freeze([
  { id: 'cube', label: 'Cube' },
  { id: 'sphere', label: 'Sphere' },
  { id: 'cylinder', label: 'Cylinder' },
  { id: 'plane', label: 'Plane' },
  { id: 'cone', label: 'Cone' },
  { id: 'torus', label: 'Torus' },
]);

export function createPresetShape(type = 'cube', { color = 0xcccccc, name = null } = {}) {
  let geometry;
  let defaultName;

  switch (type) {
    case 'sphere':
      // Radius 0.5m = 1.0m diameter
      geometry = new THREE.SphereGeometry(0.5, 32, 24);
      defaultName = 'Sphere';
      break;
    case 'cylinder':
      // Radius 0.5m, height 1.0m = 1.0m bounding box
      geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
      defaultName = 'Cylinder';
      break;
    case 'plane':
      // 1.0m x 1.0m horizontal plane
      geometry = new THREE.PlaneGeometry(1, 1);
      geometry.rotateX(-Math.PI / 2);
      defaultName = 'Plane';
      break;
    case 'cone':
      // Radius 0.5m, height 1.0m = 1.0m bounding box
      geometry = new THREE.ConeGeometry(0.5, 1, 32);
      defaultName = 'Cone';
      break;
    case 'torus':
      // Major radius 0.375m + tube 0.125m = 1.0m outer diameter
      geometry = new THREE.TorusGeometry(0.375, 0.125, 20, 40);
      geometry.rotateX(-Math.PI / 2);
      defaultName = 'Torus';
      break;
    case 'cube':
    default:
      // 1.0m x 1.0m x 1.0m cube
      geometry = new THREE.BoxGeometry(1, 1, 1);
      defaultName = 'Cube';
      break;
  }

  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.6,
    metalness: 0.1,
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
