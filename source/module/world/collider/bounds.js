// Collider "bounds": one axis-aligned box around the whole object (12 triangles). Cheap, for a heavy model that does not need exact walls.
// settings.margin grows the box on every side (metres).
import { Box3, BoxGeometry, Vector3 } from 'three';

const box    = new Box3();
const size   = new Vector3();
const center = new Vector3();

export const activate = (ctx, { store }) => ({
  shapes(object) {
    object.updateWorldMatrix(true, true);
    if (object.userData?.isBatchedProxy && store?.batchPool) {
      const local = store.batchPool.getProxyLocalBounds(object.userData.entityId);
      if (!local || local.isEmpty()) return [];
      box.copy(local).applyMatrix4(object.matrixWorld);
    } else {
      box.setFromObject(object);
    }
    if (box.isEmpty()) return [];

    const margin = ctx.settings.get('margin');
    box.getSize(size).addScalar(margin * 2);
    box.getCenter(center);
    return [new BoxGeometry(size.x, size.y, size.z).translate(center.x, center.y, center.z)];
  },
});
