// colliderDefault: collider plugin (world/collider/<name>.js) of an entity whose asset says nothing: 'mesh' = its real triangles, 'bounds' = a box, 'none' = walk through.
// colliderByType: asset type -> collider plugin, for a type that should not use the default (for example { glb: 'bounds' }).
// An entity can also name its own in the scene file: asset { type, ..., collision: 'bounds' }.
// triangleWarn: a warning is logged when the collision triangles of the scene pass this number.
export default {
  colliderDefault : 'mesh',
  colliderByType  : {},
  triangleWarn    : 500000,
};

export const ui = {
  colliderDefault : { type: 'dropdown', label: 'Default collider', options: { plugins: { host: 'world', kind: 'collider' } }, restart: true },
};
