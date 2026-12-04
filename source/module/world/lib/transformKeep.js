// transform { position: [x, y, z], rotation: [x, y, z] in degrees (XYZ), scale: [x, y, z] } <-> a three.js object. A missing field is the identity.
import { MathUtils } from 'three';

export function transformApply(object, transform = {}) {
  const [px, py, pz] = transform.position ?? [0, 0, 0];
  const [rx, ry, rz] = transform.rotation ?? [0, 0, 0];
  const [sx, sy, sz] = transform.scale    ?? [1, 1, 1];

  object.position.set(px, py, pz);
  object.rotation.set(MathUtils.degToRad(rx), MathUtils.degToRad(ry), MathUtils.degToRad(rz));
  object.scale.set(sx, sy, sz);
}

export function transformRead(object, decimals) {
  const round = (n) => Number(n.toFixed(decimals));
  const list  = (a, b, c, f = (n) => n) => [a, b, c].map((n) => round(f(n)));

  return {
    position : list(object.position.x, object.position.y, object.position.z),
    rotation : list(object.rotation.x, object.rotation.y, object.rotation.z, MathUtils.radToDeg),
    scale    : list(object.scale.x, object.scale.y, object.scale.z),
  };
}
