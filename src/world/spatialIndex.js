import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import worldSettings from '@/config/worldSettings.json';
import { ensureBvhPatched } from '@/utils/bvhSetup.js';

ensureBvhPatched();

const SPATIAL_CFG = worldSettings.spatialIndex;
const MIN_DIST = SPATIAL_CFG.minCollisionDist ?? 1e-6;
const MAX_ITER = Math.max(1, SPATIAL_CFG.collisionIterations ?? 4);

export class SpatialIndex {
  constructor({ sceneManager, eventBus, batchPool = null }) {
    if (!sceneManager) throw new Error('SpatialIndex requires sceneManager.');

    this.sceneManager = sceneManager;
    this.eventBus = eventBus ?? null;
    this.batchPool = batchPool;
    this._meshes = [];
    /**
     * Complex (per-triangle) collision used by Walk/Drone: every render mesh collides as-is, straight against its BVH.
     * Entries: { bvh, matrixWorld (live ref), owner, matrix (cached copy), inverse, worldBox }.
     */
    this._colliders = [];
    this._collidersDirty = true;
    this._raycaster = new THREE.Raycaster();
    this._raycaster.firstHitOnly = true;

    this._tmpSphere = new THREE.Sphere();
    this._tmpLocalSphere = new THREE.Sphere();
    this._tmpInvMat = new THREE.Matrix4();
    this._tmpLocalRay = new THREE.Ray();
    this._tmpClosest = new THREE.Vector3();
    this._tmpWorldClosest = new THREE.Vector3();
    this._tmpNormal = new THREE.Vector3();

    this._moveBox = new THREE.Box3();
    this._moveTmpBox = new THREE.Box3();
    this._moveTri = new THREE.Triangle();
    this._moveClosest = new THREE.Vector3();
    this._moveNormal = new THREE.Vector3();
    this._rayEnd = new THREE.Vector3();
    this._rayOrigin = new THREE.Vector3();
    this._rayBox = new THREE.Box3();
    this._rayLocal = new THREE.Ray();

    this._unsubs = [
      this.eventBus?.on?.('scene:changed', () => this.rebuild()),
    ].filter(Boolean);

    this.rebuild();
  }

  rebuild() {
    this._collidersDirty = true;
    this._meshes = [];
    this.sceneManager.worldGroup.updateMatrixWorld(true);

    this.sceneManager.worldGroup.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      for (let n = obj; n; n = n.parent) {
        if (n.name === 'ViewportGuides' || n.name === 'TransformGizmoRoot' || /grid|gizmo|guide/i.test(n.name || '') || n.material?.isShaderMaterial || n.userData?.isGizmo) return;
      }
      if (!obj.geometry.boundsTree) {
        obj.geometry.boundsTree = new MeshBVH(obj.geometry);
      }
      this._meshes.push(obj);
    });
  }

  _raycastBatched(origin, direction, maxDistance) {
    if (!this.batchPool?.forEachActiveCollider) return null;

    let closestHit = null;
    let bestDist = maxDistance;

    this.batchPool.forEachActiveCollider(({ bvh, matrixWorld, boundingBox }) => {
      this._tmpInvMat.copy(matrixWorld).invert();
      this._tmpLocalRay.origin.copy(origin).applyMatrix4(this._tmpInvMat);
      this._tmpLocalRay.direction
        .copy(direction)
        .transformDirection(this._tmpInvMat)
        .normalize();

      if (boundingBox && !this._tmpLocalRay.intersectsBox(boundingBox)) {
        return;
      }

      const hit = bvh.raycastFirst(this._tmpLocalRay, THREE.DoubleSide);
      if (!hit) return;

      hit.point.applyMatrix4(matrixWorld);
      const dist = origin.distanceTo(hit.point);
      if (dist <= bestDist) {
        bestDist = dist;
        hit.distance = dist;
        closestHit = hit;
      }
    });

    return closestHit;
  }

  raycast(origin, direction, maxDistance = Infinity) {
    let bestHit = null;

    if (this._meshes.length > 0) {
      this._raycaster.set(origin, direction);
      this._raycaster.near = 0;
      this._raycaster.far = maxDistance;
      const hits = this._raycaster.intersectObjects(this._meshes, false);
      if (hits[0]) {
        bestHit = hits[0];
      }
    }

    const batchedHit = this._raycastBatched(
      origin,
      direction,
      bestHit ? bestHit.distance : maxDistance
    );

    return batchedHit ?? bestHit;
  }

  raycastFromCamera(ndcX, ndcY, camera) {
    this._raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    return this.raycast(this._raycaster.ray.origin, this._raycaster.ray.direction, Infinity);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Movement collision: complex collision, the render mesh triangles themselves (UE5 "Use Complex Collision As Simple")
  // ---------------------------------------------------------------------------------------------------------------

  _ensureColliders() {
    if (!this._collidersDirty) return;
    this._collidersDirty = false;
    const list = [];

    for (const obj of this._meshes) {
      if (obj.isInstancedMesh || obj.isBatchedMesh || obj.userData?.collisionProfile === 'none') continue;
      list.push(this._makeCollider(obj.geometry.boundsTree, obj.matrixWorld, obj));
    }

    this.batchPool?.forEachActiveCollider?.(({ bvh, matrixWorld, proxy }) => {
      if (!bvh || proxy?.userData?.collisionProfile === 'none') return;
      list.push(this._makeCollider(bvh, matrixWorld, proxy));
    });

    this._colliders = list;
  }

  _makeCollider(bvh, matrixWorld, owner) {
    const geometry = bvh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    return {
      bvh,
      localBox: geometry.boundingBox,
      matrixWorld,
      owner,
      matrix: new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), // forces first refresh
      inverse: new THREE.Matrix4(),
      worldBox: new THREE.Box3(),
    };
  }

  /** Recomputes the cached inverse + world AABB only when the object's world matrix actually changed. */
  _refreshCollider(c) {
    const a = c.matrixWorld.elements;
    const b = c.matrix.elements;
    let same = true;
    for (let i = 0; i < 16; i++) {
      if (a[i] !== b[i]) {
        same = false;
        break;
      }
    }
    if (same) return;
    c.matrix.copy(c.matrixWorld);
    c.inverse.copy(c.matrixWorld).invert();
    c.worldBox.copy(c.localBox).applyMatrix4(c.matrixWorld);
  }

  _isActive(c) {
    const o = c.owner;
    if (o.visible === false) return false;
    if (o.userData?.isBatchedProxy && !o.parent) return false;
    return true;
  }

  /** Pushes a sphere out of every nearby mesh triangle (any scale). Returns true if the sphere was moved. */
  resolveSphere(center, radius) {
    this._ensureColliders();
    let hit = false;
    const tri = this._moveTri;
    const closest = this._moveClosest;
    const n = this._moveNormal;

    for (let it = 0; it < MAX_ITER; it++) {
      let pushed = false;
      const box = this._moveBox.set(
        this._tmpClosest.set(center.x - radius, center.y - radius, center.z - radius),
        this._tmpWorldClosest.set(center.x + radius, center.y + radius, center.z + radius)
      );

      for (const c of this._colliders) {
        if (!this._isActive(c)) continue;
        this._refreshCollider(c);
        if (!c.worldBox.intersectsBox(box)) continue;

        c.bvh.shapecast({
          intersectsBounds: (localBox) =>
            this._moveTmpBox.copy(localBox).applyMatrix4(c.matrixWorld).intersectsBox(box),
          intersectsTriangle: (t) => {
            tri.a.copy(t.a).applyMatrix4(c.matrixWorld);
            tri.b.copy(t.b).applyMatrix4(c.matrixWorld);
            tri.c.copy(t.c).applyMatrix4(c.matrixWorld);
            tri.closestPointToPoint(center, closest);
            n.subVectors(center, closest);
            const dist = n.length();
            if (dist >= radius) return false;

            if (dist > MIN_DIST) {
              n.divideScalar(dist);
            } else {
              // Centre lies exactly on the triangle: leave through the face side the centre is nearest to.
              tri.getNormal(n);
              if (n.dot(this._tmpNormal.subVectors(center, tri.a)) < 0) n.negate();
            }
            center.copy(closest).addScaledVector(n, radius);
            pushed = true;
            return false;
          },
        });
      }

      if (!pushed) break;
      hit = true;
    }
    return hit;
  }

  /**
   * Casts a ray against the mesh triangles (both faces). `direction` must be unit length.
   * Returns `{ distance, point, object }` or null. Used by Walk ground/headroom probes.
   */
  collisionRaycast(origin, direction, maxDistance = Infinity) {
    this._ensureColliders();
    const far = Number.isFinite(maxDistance) ? maxDistance : 1e5;
    const end = this._rayEnd.copy(direction).multiplyScalar(far).add(origin);
    const segBox = this._rayBox.set(
      this._tmpClosest.set(Math.min(origin.x, end.x), Math.min(origin.y, end.y), Math.min(origin.z, end.z)),
      this._tmpWorldClosest.set(Math.max(origin.x, end.x), Math.max(origin.y, end.y), Math.max(origin.z, end.z))
    );
    const ray = this._rayLocal;
    let best = null;
    let bestDist = far;

    for (const c of this._colliders) {
      if (!this._isActive(c)) continue;
      this._refreshCollider(c);
      if (!c.worldBox.intersectsBox(segBox)) continue;

      ray.origin.copy(origin).applyMatrix4(c.inverse);
      ray.direction.copy(direction).transformDirection(c.inverse).normalize();

      const hit = c.bvh.raycastFirst(ray, THREE.DoubleSide);
      if (!hit) continue;

      hit.point.applyMatrix4(c.matrixWorld);
      const dist = origin.distanceTo(hit.point);
      if (dist <= bestDist) {
        bestDist = dist;
        best = { distance: dist, point: hit.point.clone(), object: c.owner };
      }
    }
    return best;
  }

  resolveWalk(eyePosition, radius, eyeHeight) {
    let grounded = false;
    const footY = eyePosition.y - eyeHeight;

    // 1. Body push-out: waist, mid and head spheres. The head sphere follows the (crouch/jump) eye height,
    //    so ceilings block jumps and crouching fits under tables.
    this.ceilingHit = false;
    const lowY = footY + radius + SPATIAL_CFG.waistOffset;
    const headY = eyePosition.y - radius;
    // Evenly spaced (<= 1.8 radii apart) so no horizontal surface (chair seat, table top) can slip between spheres.
    const ys = [lowY];
    if (headY > lowY) {
      const n = Math.max(1, Math.ceil((headY - lowY) / (radius * 1.8)));
      for (let k = 1; k <= n; k++) ys.push(lowY + ((headY - lowY) * k) / n);
    }
    const c = new THREE.Vector3();
    for (let i = 0; i < ys.length; i++) {
      c.set(eyePosition.x, ys[i], eyePosition.z);
      const y0 = c.y;
      this.resolveSphere(c, radius);
      eyePosition.x = c.x;
      eyePosition.z = c.z;
      if (i > 0 && c.y < y0 - 1e-4) {
        eyePosition.y += c.y - y0; // ceiling push-down
        this.ceilingHit = true;
      }
    }

    // 2. Downward ground snap ray from waist to slightly below feet
    // Only steps up to `stepHeight` are climbable; anything taller (chair seats, tables) must be jumped onto,
    // so sprinting can no longer lift the player on top of it.
    const stepHeight = Math.min(SPATIAL_CFG.stepHeight ?? 0.25, eyeHeight * 0.5);
    const rayOrigin = new THREE.Vector3(eyePosition.x, footY + stepHeight, eyePosition.z);
    const hit = this.collisionRaycast(
      rayOrigin,
      new THREE.Vector3(0, -1, 0),
      stepHeight + SPATIAL_CFG.groundProbeMargin
    );
    if (hit && hit.point.y >= footY - SPATIAL_CFG.groundProbeMargin) {
      eyePosition.y = hit.point.y + eyeHeight;
      grounded = true;
    }

    return grounded;
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this._meshes = [];
    this._colliders = [];
  }
}
