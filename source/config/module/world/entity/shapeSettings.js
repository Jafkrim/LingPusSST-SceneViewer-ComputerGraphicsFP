// Basic 1m geometric primitives: cube, sphere, cylinder, plane, cone, torus.
export default {
  clickSpawnPosition : [0, 0, 0],
  category           : 'shape',
  presetCategory     : 'BasicShape',
  defaultColor       : '#cccccc',
  roughness          : 0.6,
  metalness          : 0.1,
  catalog : [
    { id: 'cube',     label: 'Box' },
    { id: 'sphere',   label: 'Sphere' },
    { id: 'cylinder', label: 'Cylinder' },
    { id: 'plane',    label: 'Plane' },
    { id: 'cone',     label: 'Cone' },
    { id: 'torus',    label: 'Torus' },
  ],
  types : {
    cube     : { defaultName: 'Box',      width: 1, height: 1, depth: 1 },
    sphere   : { defaultName: 'Sphere',   radius: 0.5, widthSegments: 32, heightSegments: 24 },
    cylinder : { defaultName: 'Cylinder', radiusTop: 0.5, radiusBottom: 0.5, height: 1, radialSegments: 32 },
    plane    : { defaultName: 'Plane',    width: 1, height: 1, rotateXRad: -1.5707963267948966 },
    cone     : { defaultName: 'Cone',     radius: 0.5, height: 1, radialSegments: 32 },
    torus    : { defaultName: 'Torus',    radius: 0.375, tube: 0.125, radialSegments: 20, tubularSegments: 40, rotateXRad: -1.5707963267948966 },
  },
};

export const ui = {
  defaultColor : { type: 'color', label: 'Default color' },
  roughness    : { type: 'slider', label: 'Roughness', min: 0, max: 1, step: 0.05 },
  metalness    : { type: 'slider', label: 'Metalness', min: 0, max: 1, step: 0.05 },
};
