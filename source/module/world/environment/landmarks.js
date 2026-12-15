import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';

// Coloured boxes to see movement against and keep walkable landmarks available across modes.
export function activate(ctx, { scene, store }) {
  const initialVisible = Boolean(ctx.settings.get('visible') ?? true);
  const collider       = ctx.settings.get('collider');

  const group = new Group();
  group.name = 'EnvironmentLandmarks';
  group.visible = initialVisible;
  group.userData.excludeFromHierarchy = true;
  group.userData.isEnvironment = true;

  const meshes = ctx.settings.get('boxes').map(({ position, size, color }) => {
    const mesh = new Mesh(new BoxGeometry(...size), new MeshStandardMaterial({ color }));
    mesh.position.set(...position);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.excludeFromHierarchy = true;
    mesh.userData.isEnvironment = true;
    group.add(mesh);
    return mesh;
  });
  scene.add(group);

  let removers = [];
  const syncSolids = (on) => {
    for (const r of removers) r();
    removers = on ? meshes.map((m) => store.solids.add(m, collider, 'landmark')) : [];
  };
  syncSolids(group.visible);

  store.environments?.set('landmarks', {
    id         : 'landmarks',
    label      : 'Landmarks',
    getVisible : () => group.visible,
    setVisible(next) {
      group.visible = Boolean(next);
      syncSolids(group.visible);
      ctx.settings.set('visible', group.visible);
    },
  });

  ctx.scope.add(() => {
    store.environments?.delete('landmarks');
    for (const r of removers) r();
    objectDispose(group);
  });
}
