// The things the player can bump into, and the questions that can be asked of them. Plain data in, plain data out: positions are { x, y, z }.
// A solid is a BVH over one world-space geometry that a collider plugin made for an object. Solids are static: the geometry was baked when it was added.
//
//   add(object, collider, owner)   build the solids of `object` with the collider plugin called `collider`; returns remove()
//   raycast(origin, direction, far)   nearest hit { point, normal, distance, owner } or null
//   groundAt(origin, distance)        nearest surface straight below origin within distance: { y, normal, distance, owner } or null
//   pushOut(position, body)           moves a capsule out of the solids: { x, y, z, hit }. body = { radius, low, high }: the capsule is the
//                                     segment from position.y + low to position.y + high (offsets of the sphere centres), widened by radius
//   empty(), stats(), clear()
//
// options: shapes(collider, object) -> BufferGeometry[] | null (null: no such collider), warn(text), slack() metres, iterations(), backfaces() boolean
import { Box3, DoubleSide, FrontSide, Line3, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const up = { x: 0, y: 1, z: 0 };

export function solidSetCreate({ shapes, warn, slack, iterations, backfaces }) {
  const solids   = new Set();     // { bvh, geometry, owner, triangles }
  const unknown  = new Set();     // collider names already warned about
  const ray      = new Ray();
  const segment  = new Line3();
  const box      = new Box3();
  const triPoint = new Vector3();
  const capPoint = new Vector3();
  const push     = new Vector3();
  const middle   = new Vector3();
  let triangles  = 0;

  const side = () => (backfaces() ? DoubleSide : FrontSide);

  function add(object, collider, owner = null) {
    const geometries = shapes(collider, object);
    if (!geometries) {
      if (!unknown.has(collider)) { unknown.add(collider); warn(`no collider plugin named "${collider}", ${owner ?? 'an object'} does not collide`); }
      return () => {};
    }

    const made = [];
    for (const geometry of geometries) {
      const count = geometry.index ? geometry.index.count / 3 : geometry.getAttribute('position').count / 3;
      if (!(count >= 1)) { geometry.dispose(); continue; }
      const solid = { bvh: new MeshBVH(geometry), geometry, owner, triangles: count };
      solids.add(solid);
      triangles += count;
      made.push(solid);
    }

    return () => {
      for (const solid of made) {
        if (!solids.delete(solid)) continue;
        triangles -= solid.triangles;
        solid.geometry.dispose();
      }
    };
  }

  function raycast(origin, direction, far = Infinity) {
    ray.origin.set(origin.x, origin.y, origin.z);
    ray.direction.set(direction.x, direction.y, direction.z).normalize();

    let best = null;
    for (const solid of solids) {
      const hit = solid.bvh.raycastFirst(ray, side());
      if (!hit || hit.distance > far || (best && hit.distance >= best.distance)) continue;

      const normal = hit.face?.normal ? { x: hit.face.normal.x, y: hit.face.normal.y, z: hit.face.normal.z } : { ...up };
      // the normal always faces the ray, whichever side of the triangle was hit
      if (normal.x * ray.direction.x + normal.y * ray.direction.y + normal.z * ray.direction.z > 0) { normal.x = -normal.x; normal.y = -normal.y; normal.z = -normal.z; }
      best = { distance: hit.distance, point: { x: hit.point.x, y: hit.point.y, z: hit.point.z }, normal, owner: solid.owner };
    }
    return best;
  }

  function groundAt(origin, distance) {
    const hit = raycast(origin, { x: 0, y: -1, z: 0 }, distance);
    return hit && { y: hit.point.y, normal: hit.normal, distance: hit.distance, owner: hit.owner };
  }

  function pushOut(position, { radius, low, high }) {
    segment.start.set(position.x, position.y + low, position.z);
    segment.end.set(position.x, position.y + Math.max(low, high), position.z);
    const limit = radius - slack();
    let hit = false;

    for (let round = 0; round < iterations(); round++) {
      box.makeEmpty().expandByPoint(segment.start).expandByPoint(segment.end);
      box.min.addScalar(-radius);
      box.max.addScalar(radius);
      let moved = false;

      for (const solid of solids) {
        solid.bvh.shapecast({
          intersectsBounds   : (bounds) => bounds.intersectsBox(box),
          intersectsTriangle : (triangle) => {
            const distance = triangle.closestPointToSegment(segment, triPoint, capPoint);
            if (distance >= limit) return;

            push.subVectors(capPoint, triPoint);
            if (push.lengthSq() < 1e-12) {
              // the segment touches the triangle: push along its normal, towards the middle of the capsule
              triangle.getNormal(push);
              middle.addVectors(segment.start, segment.end).multiplyScalar(0.5).sub(triPoint);
              if (push.dot(middle) < 0) push.negate();
            }
            push.normalize().multiplyScalar(radius - distance);
            segment.start.add(push);
            segment.end.add(push);
            moved = true;
          },
        });
      }
      if (!moved) break;
      hit = true;
    }

    return { x: segment.start.x, y: segment.start.y - low, z: segment.start.z, hit };
  }

  return {
    add,
    raycast,
    groundAt,
    pushOut,
    empty : () => solids.size === 0,
    stats : () => ({ solids: solids.size, triangles }),
    clear() {
      for (const solid of solids) solid.geometry.dispose();
      solids.clear();
      triangles = 0;
    },
  };
}
