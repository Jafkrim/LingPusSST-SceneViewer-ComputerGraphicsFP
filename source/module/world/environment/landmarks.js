import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';

// Coloured boxes to see movement against. Replaced by the loaded scene later.
export function activate(ctx, { scene, store }) {
  const meshes = ctx.settings.get('boxes').map(({ position, size, color }) => {
    const mesh = new Mesh(new BoxGeometry(...size), new MeshStandardMaterial({ color }));
    mesh.position.set(...position);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    ctx.scope.add(store.solids.add(mesh, ctx.settings.get('collider'), 'landmark'));
    return mesh;
  });
  ctx.scope.add(() => meshes.forEach(objectDispose));
}
