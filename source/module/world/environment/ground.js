import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { GridHelper, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';

export function activate(ctx, { scene, store }) {
  const { visible: initialVisible = true, size, color, roughness, grid, collider } = ctx.settings.all();

  const group = new Group();
  group.name = 'EnvironmentGround';
  group.visible = Boolean(initialVisible);
  group.userData.excludeFromHierarchy = true;
  group.userData.isEnvironment = true;

  const plane = new Mesh(new PlaneGeometry(size, size), new MeshStandardMaterial({ color, roughness }));
  plane.rotation.x    = -Math.PI / 2;
  plane.receiveShadow = true;
  plane.userData.excludeFromHierarchy = true;
  plane.userData.isEnvironment = true;

  const lines = new GridHelper(size, grid.divisions, grid.colorCenter, grid.colorLine);
  lines.position.y = grid.lift;
  lines.userData.excludeFromHierarchy = true;
  lines.userData.isEnvironment = true;

  group.add(plane, lines);
  scene.add(group);

  let removeSolid = () => {};
  const syncSolid = (on) => {
    removeSolid();
    removeSolid = on ? store.solids.add(plane, collider, 'ground') : () => {};
  };
  syncSolid(group.visible);

  store.environments?.set('ground', {
    id         : 'ground',
    label      : 'Environment Ground',
    getVisible : () => group.visible,
    setVisible(next) {
      group.visible = Boolean(next);
      syncSolid(group.visible);
      ctx.settings.set('visible', group.visible);
    },
  });

  ctx.scope.add(() => {
    store.environments?.delete('ground');
    removeSolid();
    objectDispose(group);
  });
}
