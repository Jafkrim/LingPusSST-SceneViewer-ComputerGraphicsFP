import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { GridHelper, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';

export function activate(ctx, { scene, store }) {
  const { size, color, roughness, grid, collider } = ctx.settings.all();

  const plane = new Mesh(new PlaneGeometry(size, size), new MeshStandardMaterial({ color, roughness }));
  plane.rotation.x    = -Math.PI / 2;
  plane.receiveShadow = true;
  scene.add(plane);
  ctx.scope.add(store.solids.add(plane, collider, 'ground'));

  const lines = new GridHelper(size, grid.divisions, grid.colorCenter, grid.colorLine);
  lines.position.y = grid.lift;
  scene.add(lines);

  ctx.scope.add(() => { objectDispose(plane); objectDispose(lines); });
}
