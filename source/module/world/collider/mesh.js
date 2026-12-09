// Collider "mesh": the real triangles of the object (every mesh inside it), in world space. Exact, and works for a box, a glTF model or anything else.
// A collider plugin returns { shapes(object) -> BufferGeometry[] }: geometries in WORLD space that stand for the object when something bumps into it.
// The caller (the world's solid set) builds the BVH and disposes the geometries. Static: the shape is taken when the scene is built.
import { geometryBake } from '../lib/geometryBake.js';
import { Mesh } from 'three';

export const activate = (ctx, { store }) => ({
  shapes(object) {
    object.updateWorldMatrix(true, true);

    if (object.userData?.isBatchedProxy && store?.batchPool) {
      const data = store.batchPool.getProxyRenderParts(object.userData.entityId);
      if (!data) return [];
      const list = [];
      for (const part of data.parts) {
        if (!part.geometry) continue;
        const temp = new Mesh(part.geometry);
        temp.matrixWorld.copy(object.matrixWorld);
        const baked = geometryBake(temp);
        if (baked) list.push(baked);
      }
      return list;
    }

    const list = [];
    const take = (node) => {
      const geometry = node.isMesh ? geometryBake(node) : null;
      if (geometry) list.push(geometry);
    };
    if (ctx.settings.get('skipHidden')) object.traverseVisible(take);
    else object.traverse(take);
    return list;
  },
});
